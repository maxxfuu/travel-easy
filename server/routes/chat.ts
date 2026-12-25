import { randomUUID } from "node:crypto"
import { Hono } from "hono"
import { AskSky, type SkyEvent } from "../../shared/api.js"
import { ApiFailure, body, forLog, type Env } from "../http.js"
import { count } from "../metrics.js"
import { spendQuestion } from "../plans.js"
import { askSky } from "../sky.js"

/** Questions for Sky. The answer comes in parts, one JSON object per line: see SkyEvent. */
export const chat = new Hono<Env>()

chat.post("/", async (c) => {
  const left = new AbortController()
  const { db, user } = c.var
  const { headers } = c.req.raw
  const trace = randomUUID()
  // Refuses when Sky isn't set up, before anything is counted. Nothing is asked until the first part is read.
  const asked = await body(c, AskSky)
  const events = askSky(db, asked, left.signal, ({ model, read, wrote, seconds }) =>
    // The names PostHog knows, so that it can work out what Sky costs.
    count("$ai_generation", user.id, headers, { $ai_trace_id: trace, $ai_provider: "gemini", $ai_model: model, $ai_input_tokens: read, $ai_output_tokens: wrote, $ai_latency: seconds }),
  )
  // Vercel sets the first itself and drops what a visitor sends, so it can't be made up.
  const ip = (c.req.header("x-vercel-forwarded-for") ?? c.req.header("x-forwarded-for") ?? "").split(",")[0].trim()
  const { giveBack, plan } = await spendQuestion(db, user, ip).catch((e: unknown) => {
    // Our own words, so they say which limit it was.
    if (e instanceof ApiFailure) count("hit a limit", user.id, headers, { why: e.message })
    throw e
  })
  const about = { plan: plan ?? "none", language: asked.language }
  count("asked Sky", user.id, headers, { ...about, files: asked.files.length, places: asked.trip.places.length, days: asked.trip.days.length, first: asked.earlier.length === 0 })
  const from = Date.now()
  let spots = 0
  const ended = (how: string) => count("Sky finished", user.id, headers, { ...about, how, spots, seconds: Math.round((Date.now() - from) / 1000) })
  let gotSomething = false
  const encoder = new TextEncoder()
  const line = (event: SkyEvent) => encoder.encode(`${JSON.stringify(event)}\n`)
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await events.next()
        if (done) {
          controller.close()
          ended("answered")
        } else {
          if (value.type === "spots") spots += value.spots.length
          gotSomething ||= ["answer", "spots", "edit", "hotels"].includes(value.type)
          controller.enqueue(line(value))
        }
      } catch (e) {
        if (left.signal.aborted) return
        // It went wrong here before they got anything, so it doesn't count. Leaving early does.
        if (!gotSomething) await giveBack().catch((e: unknown) => console.error("chat:", forLog(e)))
        // Too late for an error status.
        if (!(e instanceof ApiFailure)) console.error("chat:", forLog(e))
        controller.enqueue(line({ type: "error", code: e instanceof ApiFailure ? "unavailable" : "internal", message: e instanceof ApiFailure ? e.message : "Something went wrong on our side. Try again." }))
        controller.close()
        ended("failed")
      }
    },
    // The person left or asked something else.
    async cancel() {
      left.abort()
      ended("stopped")
      await events.return(undefined)
    },
  })
  return c.body(stream, 200, { "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no" })
})
