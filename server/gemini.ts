import { z } from "zod"
import type { AskSky } from "../shared/api.js"
import { ApiFailure } from "./http.js"

/** Google's Gemini, for the thinking behind Sky. Chosen for being near the top of arena.ai at a fraction of the price. */
const MODEL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash"

type File = z.output<typeof AskSky>["files"][number]
type Usage = { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }
/** What one answer took. Only numbers. */
export type Used = { model: string; read: number; wrote: number; seconds: number }
type Answer = { usageMetadata?: Usage; candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] }
type Ask<S extends z.ZodType> = {
  shape: S
  /** Ours. */
  rules: string
  /** Anything, also what strangers wrote. */
  input: unknown
  files?: File[]
  /** Once in a while it never answers, and asking again helps. How long to wait for that. */
  patienceMs: number
  signal: AbortSignal
  /** Told once it has answered. */
  onUsed?: (used: Used) => void
}

function problem(what: string) {
  // Never the question or the answer.
  console.warn(`sky: Gemini ${what}`)
  return new ApiFailure("unavailable", "Sky isn't answering. Try again in a minute.")
}

const inline = (files: File[]) => files.map((f) => ({ inlineData: { mimeType: f.type, data: f.data } }))

/** How much it would have to read, which costs nothing to ask. */
export async function tokensIn(files: File[], signal: AbortSignal): Promise<number> {
  try {
    const res = await fetch(`${MODEL}:countTokens`, {
      method: "POST",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
      body: JSON.stringify({ contents: [{ role: "user", parts: inline(files) }] }),
    })
    return z.object({ totalTokens: z.number() }).parse(await res.json()).totalTokens
  } catch {
    // Without knowing, it isn't sent.
    throw problem("couldn't count a file")
  }
}

/** Asks for an answer in the given shape, and gives its text as it's written. */
async function* write<S extends z.ZodType>({ shape, rules, input, files = [], patienceMs, signal, onUsed }: Ask<S>): AsyncGenerator<string> {
  const { $schema: _, ...schema } = z.toJSONSchema(shape)
  // The seed makes the same question lead to the same searches more often, which are quick the second time.
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: rules }] },
    contents: [{ role: "user", parts: [...inline(files), { text: JSON.stringify(input) }] }],
    // Plenty for ten places and the thinking before them. One that never ends can't cost much.
    generationConfig: { maxOutputTokens: 12_000, responseMimeType: "application/json", responseJsonSchema: schema, seed: 1, thinkingConfig: { thinkingLevel: "low" } },
  })
  for (let attempt = 1; ; attempt++) {
    const slow = new AbortController()
    const timer = setTimeout(() => slow.abort(), patienceMs)
    let started = false
    let usage: Usage = {}
    const from = Date.now()
    let why = "couldn't be reached in time"
    try {
      const res = await fetch(`${MODEL}:streamGenerateContent?alt=sse`, {
        method: "POST",
        signal: AbortSignal.any([signal, slow.signal]),
        headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY! },
        body,
      })
      if (!res.ok || !res.body) {
        why = `answered ${res.status}`
        // It's often busy for only a moment. Anything else stays wrong.
        if (res.status < 500 && res.status !== 429) attempt = 2
        throw new Error(why)
      }
      let rest = ""
      for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
        const lines = (rest + chunk).split("\n")
        rest = lines.pop()!
        for (const line of lines) {
          if (!line.startsWith("data:")) continue
          const { candidates, usageMetadata } = JSON.parse(line.slice(5)) as Answer
          // The last one has the totals.
          usage = usageMetadata ?? usage
          const text = (candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("")
          if (!text) continue
          clearTimeout(timer)
          started = true
          yield text
        }
      }
      if (started) {
        const { promptTokenCount = 0, candidatesTokenCount = 0, thoughtsTokenCount = 0 } = usage
        onUsed?.({ model: MODEL.split("/").at(-1)!, read: promptTokenCount, wrote: candidatesTokenCount + thoughtsTokenCount, seconds: (Date.now() - from) / 1000 })
        return
      }
      why = "gave no answer"
      throw new Error(why)
    } catch {
      // Once some of it is out, starting over would say it twice.
      if (started || attempt >= 2 || signal.aborted) throw problem(started ? "broke off" : why)
      await new Promise((resolve) => setTimeout(resolve, 500))
    } finally {
      clearTimeout(timer)
    }
  }
}

/** The whole answer at once. */
export async function askGemini<S extends z.ZodType>(ask: Ask<S>): Promise<z.output<S>> {
  let text = ""
  for await (const part of write(ask)) text += part
  try {
    return ask.shape.parse(JSON.parse(text))
  } catch {
    throw problem("gave no usable answer")
  }
}

/**
 * An answer like `{ [words]: "...", [list]: [{...}, ...] }`, in parts: more of the words as they're written, and each
 * item of the list as soon as it's complete. Items aren't checked yet.
 */
export async function* streamGemini<S extends z.ZodType>(ask: Ask<S>, words: string, list: string): AsyncGenerator<{ words: string } | { item: unknown }> {
  const reader = partsOf(words, list)
  for await (const part of write(ask)) yield* reader(part)
}

/** Reads such JSON while it's still coming in. */
export function partsOf(words: string, list: string) {
  let all = ""
  let said = 0
  /** Where to go on in the list. */
  let at = -1
  const startOf = (key: string, opening: string) => {
    const m = new RegExp(`"${key}"\\s*:\\s*\\${opening}`).exec(all)
    return m ? m.index + m[0].length : -1
  }
  /** Where the text that starts at `from` ends, or -1 while it's still being written. */
  const endOfText = (from: number) => {
    for (let i = from; i < all.length; i++) {
      if (all[i] === "\\") i++
      else if (all[i] === '"') return i
    }
    return -1
  }
  return function* (more: string): Generator<{ words: string } | { item: unknown }> {
    all += more
    const from = startOf(words, '"')
    if (from < 0) return
    const end = endOfText(from)
    // Not half an escape, like \u30.
    const raw = end < 0 ? all.slice(from).replace(/\\(u[\da-f]{0,3})?$/i, (cut, _u, i: number, s: string) => (/(^|[^\\])(\\\\)*$/.test(s.slice(0, i)) ? "" : cut)) : all.slice(from, end)
    const text = JSON.parse(`"${raw}"`) as string
    // Nor half an emoji.
    const whole = end < 0 && /[\ud800-\udbff]$/.test(text) ? text.slice(0, -1) : text
    if (whole.length > said) {
      yield { words: whole.slice(said) }
      said = whole.length
    }
    if (end < 0) return
    if (at < 0) at = startOf(list, "[")
    while (at >= 0) {
      const open = all.indexOf("{", at)
      if (open < 0) return
      let depth = 0
      let close = -1
      for (let i = open; i < all.length && close < 0; i++) {
        if (all[i] === '"') {
          i = endOfText(i + 1)
          if (i < 0) return
        } else if (all[i] === "{") depth++
        else if (all[i] === "}" && --depth === 0) close = i
      }
      if (close < 0) return
      yield { item: JSON.parse(all.slice(open, close + 1)) as unknown }
      at = close + 1
    }
  }
}
