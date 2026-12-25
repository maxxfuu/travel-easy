import { eq, lt } from "drizzle-orm"
import type { Db } from "./db/client.js"
import { skySearch } from "./db/schema.js"
import { forLog } from "./http.js"

/**
 * What people post on TikTok, YouTube and Instagram, through Monid (https://monid.ai). A question costs about $0.005
 * of its balance. When that's used up, its free searches take over: slower, not for Instagram, and at most 50 an hour
 * for everyone together. What was found is kept for a week, for whoever searches the same next.
 */
const HOST = "https://api.monid.ai/v1"
const DAY_MS = 86_400_000
const KEEP_MS = 7 * DAY_MS
const KEEP_IN_MEMORY = 200
const POLL_MS = 300

export const PLATFORMS = ["tiktok", "youtube", "instagram"] as const
export type Platform = (typeof PLATFORMS)[number]
export type Post = { platform: Platform; url: string; author: string; date: string; views: number | null; /** The place it's tagged with. */ at: string; text: string }

/** Nothing left to search with for now. */
export class UsedUp extends Error {}

type Found = Omit<Post, "platform">
type Source = { provider: string; endpoint: string; input: (query: string) => object; read: (output: never) => Found[] }

const day = (seconds?: number) => (seconds ? new Date(seconds * 1000).toISOString().slice(0, 10) : "")

type FreeVideos = { videos?: { url: string; title?: string; text?: string | null; author?: { handle?: string }; channel?: string | { name?: string }; views?: number | null; postedAt?: string | null }[] } | null
const free = (platform: string): Source => ({
  provider: "sft",
  endpoint: `/free/${platform}/search`,
  input: (query) => ({ body: { query, limit: 10 } }),
  read: (output: FreeVideos) =>
    (output?.videos ?? []).map((v) => ({
      url: v.url,
      author: v.author?.handle ?? (typeof v.channel === "string" ? v.channel : v.channel?.name) ?? "",
      date: v.postedAt?.slice(0, 10) ?? "",
      views: v.views ?? null,
      at: "",
      text: [v.title, v.text].filter(Boolean).join("\n"),
    })),
})

/** The quickest for each, then what to try when it fails. */
const SOURCES: Record<Platform, Source[]> = {
  tiktok: [
    {
      provider: "unlimitedscrapers",
      endpoint: "/tiktok/search-keyword",
      input: (query) => ({ queryParams: { query, count: 12, fields: "clean" } }),
      read: (output: { data?: { url: string; desc?: string; create_time?: string; author?: { username?: string }; stats?: { views?: number } }[] } | null) =>
        (output?.data ?? []).map((v) => ({ url: v.url, author: v.author?.username ?? "", date: v.create_time?.slice(0, 10) ?? "", views: v.stats?.views ?? null, at: "", text: v.desc ?? "" })),
    },
    free("tiktok"),
  ],
  youtube: [
    {
      provider: "crawl4ai",
      endpoint: "/youtube/search",
      input: (query) => ({ body: { query, limit: 10 } }),
      read: (output: { rows?: { url: string; title?: string; description?: string; channel?: string; published?: string; views?: number }[] } | null) =>
        (output?.rows ?? []).map((v) => ({ url: v.url, author: v.channel ?? "", date: v.published ?? "", views: v.views ?? null, at: "", text: [v.title, v.description].filter(Boolean).join("\n") })),
    },
    free("youtube"),
  ],
  instagram: [
    {
      provider: "anyapi",
      endpoint: "/instagram.web_reels_search",
      input: (query) => ({ body: { query, max_cost_usd: 0.002 } }),
      read: (output: { data?: { reels?: { url: string; caption?: string | null; createdUtc?: number; username?: string; locationName?: string | null }[] } } | null) =>
        (output?.data?.reels ?? []).map((v) => ({ url: v.url, author: v.username ?? "", date: day(v.createdUtc), views: null, at: v.locationName ?? "", text: v.caption ?? "" })),
    },
  ],
}

const SITES: Record<Platform, RegExp> = { tiktok: /(^|\.)tiktok\.com$/, youtube: /(^|\.)(youtube\.com|youtu\.be)$/, instagram: /(^|\.)instagram\.com$/ }
/** Only links that really go there. */
const isOn = (platform: Platform, url: string) => URL.canParse(url) && new URL(url).protocol === "https:" && SITES[platform].test(new URL(url).hostname)

/** Postgres can't store a null character, nor half an emoji. */
const clean = (s: string, max: number) => s.slice(0, max).replace(/\p{Surrogate}/gu, "").replaceAll("\0", "")

type Run = { runId?: string; status?: string; output?: unknown; providerResponse?: { httpStatus?: number } }

async function run({ provider, endpoint, input }: Source, query: string, signal: AbortSignal): Promise<unknown> {
  const headers = { Authorization: `Bearer ${process.env.MONID_API_KEY}`, "Content-Type": "application/json" }
  const check = (status: number) => {
    // 402: the balance is used up. 429: too many calls.
    if (status === 402 || status === 429) throw new UsedUp()
    if (status >= 400) throw new Error(`${provider} answered ${status}`)
  }
  let res = await fetch(`${HOST}/run`, { method: "POST", signal, headers, body: JSON.stringify({ provider, endpoint, input: input(query) }) })
  check(res.status)
  let found = (await res.json()) as Run
  while (found.status !== "COMPLETED") {
    if (found.status === "FAILED" || !found.runId) throw new Error(`${provider} failed`)
    await new Promise((resolve) => setTimeout(resolve, POLL_MS))
    res = await fetch(`${HOST}/runs/${encodeURIComponent(found.runId)}`, { signal, headers })
    check(res.status)
    found = (await res.json()) as Run
  }
  check(found.providerResponse?.httpStatus ?? 200)
  return found.output
}

const memory = new Map<string, { at: number; posts: Post[] }>()
function remember(key: string, at: number, posts: Post[]) {
  memory.delete(key)
  memory.set(key, { at, posts })
  if (memory.size > KEEP_IN_MEMORY) memory.delete(memory.keys().next().value!)
}

/** `current`: for what changes quickly, like events. Then nothing older than a day will do. */
export async function searchPosts(db: Db, platform: Platform, query: string, signal: AbortSignal, current = false): Promise<Post[]> {
  // The order of the words makes little difference to what comes up.
  const key = `${platform} ${query.normalize("NFKC").toLowerCase().split(/\s+/).filter(Boolean).sort().join(" ")}`
  const fresh = (at: number) => Date.now() - at < (current ? DAY_MS : KEEP_MS)
  const mine = memory.get(key)
  if (mine && fresh(mine.at)) return mine.posts
  // Without the database, it only takes longer.
  const [kept] = await db.select().from(skySearch).where(eq(skySearch.key, key)).catch(() => [])
  if (kept && fresh(kept.at.getTime())) {
    remember(key, kept.at.getTime(), kept.posts)
    return kept.posts
  }

  let problem: unknown
  for (const source of SOURCES[platform]) {
    try {
      const found = source.read((await run(source, query, signal)) as never)
      const posts = found.filter((p) => isOn(platform, p.url)).map((p) => ({ ...p, platform, author: clean(p.author, 100), at: clean(p.at, 200), text: clean(p.text, 900) }))
      if (posts.length === 0) return posts
      const at = new Date()
      remember(key, at.getTime(), posts)
      await Promise.all([
        db.insert(skySearch).values({ key, posts, at }).onConflictDoUpdate({ target: skySearch.key, set: { posts, at } }),
        db.delete(skySearch).where(lt(skySearch.at, new Date(Date.now() - KEEP_MS))),
      ]).catch((e: unknown) => console.warn("sky: couldn't keep a search:", forLog(e)))
      return posts
    } catch (e) {
      problem = e
      if (signal.aborted) break
    }
  }
  throw problem
}

const HANDLE_MS = 1500
/** The @name of whoever posted a video, from YouTube itself. Empty when it can't be told. */
export async function handleOnYouTube(video: string, signal: AbortSignal): Promise<string> {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(video)}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(HANDLE_MS)]) })
    const { author_url } = (await res.json()) as { author_url?: string }
    return clean(decodeURIComponent(/\/@([^/?#]+)$/.exec(author_url ?? "")?.[1] ?? ""), 100)
  } catch {
    return ""
  }
}
