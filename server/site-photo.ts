import { lookup } from "node:dns"
import http, { type IncomingMessage } from "node:http"
import https from "node:https"
import { BlockList, isIP, type LookupFunction } from "node:net"

/**
 * The preview photo and description a hotel's own website publishes for link previews.
 * Browsers can't read other sites' pages, so the server does.
 */
const MAX_BYTES = 400_000
const TIMEOUT_MS = 8000

/**
 * Addresses on the server or its network, which a web page must never be able to reach through here.
 * Node checks IPv4 addresses written as IPv6 against the IPv4 rules by itself.
 */
const internal = new BlockList()
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const)
  internal.addSubnet(net, bits, "ipv4")
for (const [net, bits] of [["::", 127], ["64:ff9b::", 96], ["fc00::", 7], ["fe80::", 10], ["ff00::", 8]] as const)
  internal.addSubnet(net, bits, "ipv6")

const isInternal = (address: string) => internal.check(address, isIP(address) === 6 ? "ipv6" : "ipv4")

/** Checks the very address that gets connected to, so a name can't point elsewhere between a check and the request. */
export const publicLookup: LookupFunction = (host, options, done) =>
  lookup(host, { ...options, all: true }, (error, found) => {
    if (error) return done(error, [])
    if (found.length === 0 || found.some((a) => isInternal(a.address))) return done(new Error("Not a public address."), [])
    if (options.all) done(null, found)
    else done(null, found[0].address, found[0].family)
  })

/** Names are checked by `publicLookup`; an address written out never gets looked up. */
export function mayVisit(url: URL) {
  if (!/^https?:$/.test(url.protocol) || (url.port && url.port !== "80" && url.port !== "443")) return false
  const host = url.hostname.replace(/^\[|\]$/g, "")
  return isIP(host) === 0 || !isInternal(host)
}

function open(url: URL, method: "GET" | "HEAD", signal: AbortSignal): Promise<IncomingMessage> {
  if (!mayVisit(url)) return Promise.reject(new Error("Not a public address."))
  return new Promise((resolve, reject) => {
    const headers = { "User-Agent": "Mozilla/5.0 (compatible; SkyHop link preview)", "Accept-Language": "en", Accept: method === "GET" ? "text/html" : "*/*", "Accept-Encoding": "identity" }
    ;(url.protocol === "https:" ? https : http).request(url, { method, headers, signal, lookup: publicLookup, agent: false }, resolve).on("error", reject).end()
  })
}

/** Follows redirects by hand, so each address is checked. */
async function readPage(start: URL): Promise<{ html: string; url: URL } | null> {
  const signal = AbortSignal.timeout(TIMEOUT_MS)
  let url = start
  for (let hop = 0; hop < 5; hop++) {
    const res = await open(url, "GET", signal)
    try {
      const { statusCode: status = 0, headers } = res
      if (status >= 300 && status < 400 && headers.location) {
        url = new URL(headers.location, url)
        continue
      }
      if (status !== 200 || !headers["content-type"]?.includes("html") || (headers["content-encoding"] ?? "identity") !== "identity") return null
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of res as AsyncIterable<Buffer>) {
        chunks.push(chunk)
        size += chunk.length
        if (size > MAX_BYTES) break
      }
      return { html: Buffer.concat(chunks).toString("utf8"), url }
    } finally {
      res.destroy()
    }
  }
  return null
}

/** A picture this small is a placeholder or a blank, not a photo. */
const MIN_PHOTO_BYTES = 15_000

async function isPhoto(image: string) {
  const url = new URL(image)
  if (!mayVisit(url)) return false
  const res = await open(url, "HEAD", AbortSignal.timeout(4000)).catch(() => null)
  res?.destroy()
  const size = Number(res?.statusCode === 200 && res.headers["content-length"])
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
  // Without "<" in it, a page full of unfinished tags can't keep the server busy.
  const tags = html.match(/<meta\b[^<>]*>/gi) ?? []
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

/** Both are null when the site can't be read or has none. */
export async function findSitePhoto(address: string): Promise<ReturnType<typeof readPreview>> {
  try {
    const page = await readPage(new URL(address))
    if (!page) return { image: null, description: null }
    const preview = readPreview(page.html, page.url)
    return preview.image && !(await isPhoto(preview.image)) ? { ...preview, image: null } : preview
  } catch {
    return { image: null, description: null }
  }
}
