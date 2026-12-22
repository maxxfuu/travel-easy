import { lookup } from "node:dns/promises"
import type { IncomingMessage, ServerResponse } from "node:http"
import { BlockList, isIP } from "node:net"
import type { Plugin } from "vite"

/**
 * Serves /api/site-photo while Vite runs (dev and preview): the preview photo and description a hotel's own
 * website publishes for link previews. Browsers can't read other sites' pages, so the local server does.
 */
const MAX_BYTES = 400_000
const TIMEOUT_MS = 8000

/**
 * Addresses on this computer or its network, which a web page must never be able to reach through here.
 * Node checks IPv4 addresses written as IPv6 against the IPv4 rules by itself.
 */
const internal = new BlockList()
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const)
  internal.addSubnet(net, bits, "ipv4")
for (const [net, bits] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const)
  internal.addSubnet(net, bits, "ipv6")

export async function isPublic(url: URL) {
  if (!/^https?:$/.test(url.protocol) || (url.port && url.port !== "80" && url.port !== "443")) return false
  const host = url.hostname.replace(/^\[|\]$/g, "")
  const found = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => [])
  return found.length > 0 && found.every((a) => !internal.check(a.address, a.family === 6 ? "ipv6" : "ipv4"))
}

/** Follows redirects by hand, so each address is checked first. */
async function readPage(start: URL): Promise<{ html: string; url: URL } | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let url = start
  for (let hop = 0; hop < 5; hop++) {
    if (!(await isPublic(url))) return null
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { "User-Agent": "Mozilla/5.0 (compatible; TravelEasy link preview)", "Accept-Language": "en", Accept: "text/html" },
    })
    const next = res.headers.get("location")
    if (res.status >= 300 && res.status < 400 && next) {
      await res.body?.cancel()
      url = new URL(next, url)
      continue
    }
    if (!res.ok || !res.body || !res.headers.get("content-type")?.includes("html")) return null
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of res.body) {
      chunks.push(chunk)
      size += chunk.length
      if (size > MAX_BYTES) break
    }
    return { html: Buffer.concat(chunks).toString("utf8"), url }
  }
  return null
}

/** A picture this small is a placeholder or a blank, not a photo. */
const MIN_PHOTO_BYTES = 15_000

async function isPhoto(image: string) {
  const url = new URL(image)
  if (!(await isPublic(url))) return false
  const res = await fetch(url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(4000) }).catch(() => null)
  const size = Number(res?.ok && res.headers.get("content-length"))
  // Not every server says; the card copes if the image turns out not to load.
  return !size || size >= MIN_PHOTO_BYTES
}

const decode = (s: string) =>
  s
    .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&(apos|rsquo);/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")

export function readPreview(html: string, base: URL) {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? []
  const meta = (...names: string[]) => {
    for (const name of names) {
      const tag = tags.find((t) => new RegExp(`\\b(property|name)\\s*=\\s*["']${name}["']`, "i").test(t))
      const content = tag?.match(/\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i)
      const value = decode((content?.[1] ?? content?.[2] ?? "").trim())
      if (value) return value
    }
    return null
  }
  let image = meta("og:image", "og:image:url", "twitter:image")
  try {
    const url = image && new URL(image, base)
    image = url && /^https?:$/.test(url.protocol) ? url.href : null
  } catch {
    image = null
  }
  return { image, description: meta("og:description", "description")?.slice(0, 300) ?? null }
}

async function handle(req: IncomingMessage, res: ServerResponse) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
    res.end(JSON.stringify(body))
  }
  const site = req.headers["sec-fetch-site"]
  if (req.method !== "GET" || (site && site !== "same-origin")) return send(403, { error: "Not allowed." })
  try {
    const page = await readPage(new URL(new URL(req.url ?? "/", "http://localhost").searchParams.get("url") ?? ""))
    const preview = page ? readPreview(page.html, page.url) : { image: null, description: null }
    if (preview.image && !(await isPhoto(preview.image))) preview.image = null
    send(200, preview)
  } catch {
    send(200, { image: null, description: null })
  }
}

export function sitePhotoProxy(): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse) => void handle(req, res)
  return {
    name: "travel-easy:site-photo",
    configureServer: (server) => void server.middlewares.use("/api/site-photo", middleware),
    configurePreviewServer: (server) => void server.middlewares.use("/api/site-photo", middleware),
  }
}
