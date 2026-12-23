/**
 * Google and Apple sign-in for the Mac app (skyhop-now/skyhop-mac). Google refuses to sign anyone in inside an app's own
 * window, so it happens in their browser, which then hands the app a one-time code:
 *
 * 1. The app opens /api/auth/mac/start in the browser, and waits on a port of 127.0.0.1.
 * 2. After Google or Apple, /finish sends the browser to that port with a code. It only ever goes to their own computer.
 * 3. The app trades the code for a session of its own at /exchange.
 *
 * As in OAuth's PKCE, the app keeps a secret and /start is only given its hash, so the code is no use to anyone else.
 */
import { createHash, randomBytes } from "node:crypto"
import { createAuthEndpoint, getSessionFromCtx } from "better-auth/api"
import { setSessionCookie } from "better-auth/cookies"
import type { BetterAuthPlugin } from "better-auth"
import type { Context } from "hono"
import { z } from "zod"
import type { Env } from "./http.js"

const CODE_MS = 2 * 60_000
/** How long ago Google or Apple may have signed them in. /finish comes right after, so an older session isn't from this. */
const JUST_NOW_MS = 60_000

const hash = (text: string) => createHash("sha256").update(text).digest("base64url")
const Secret = z.string().regex(/^[\w-]{43}$/)

/** Where the app is waiting. */
const Waiting = z.object({
  challenge: Secret,
  port: z.string().regex(/^\d{4,5}$/).refine((port) => +port >= 1024 && +port <= 65535),
  /** Part of the address, so the app knows the visit is about this attempt. */
  id: z.string().regex(/^[\w-]{16,64}$/),
})
const Start = Waiting.extend({ provider: z.enum(["google", "apple"]) })

const backToApp = ({ port, id }: z.infer<typeof Waiting>, answer: { code: string } | { error: string }) =>
  `http://127.0.0.1:${port}/${id}?${new URLSearchParams(answer)}`

/** GET /api/auth/mac/start: the same as pressing the button on the login page, except for where it ends. */
export async function startMacSignIn(c: Context<Env>) {
  const query = Start.safeParse(c.req.query())
  if (!query.success) return c.json({ code: "BAD_REQUEST", message: "Start signing in from the Mac app." }, 400)
  const { provider, ...waiting } = query.data
  const url = new URL(c.req.url)
  const next = `/api/auth/mac/finish?${new URLSearchParams(waiting)}`
  // Through the front door, so the usual limits count here too.
  const headers = new Headers(c.req.raw.headers)
  headers.set("Origin", url.origin)
  headers.set("Content-Type", "application/json")
  headers.delete("Content-Length")
  const res = await c.var.auth.handler(
    new Request(new URL("/api/auth/sign-in/social", url), { method: "POST", headers, body: JSON.stringify({ provider, callbackURL: next, errorCallbackURL: next, disableRedirect: true }) }),
  )
  const answer = (await res.json().catch(() => ({}))) as { url?: string; code?: string }
  if (!res.ok || !answer.url) return c.redirect(backToApp(waiting, { error: res.status === 429 ? "too_many" : answer.code === "PROVIDER_NOT_FOUND" ? "not_set_up" : "failed" }))
  for (const cookie of res.headers.getSetCookie()) c.header("Set-Cookie", cookie, { append: true })
  return c.redirect(answer.url)
}

export const macSignIn = () =>
  ({
    id: "mac",
    endpoints: {
      macFinish: createAuthEndpoint("/mac/finish", { method: "GET", query: Waiting.extend({ error: z.string().optional() }) }, async (ctx) => {
        const { error, ...waiting } = ctx.query
        if (error !== undefined) throw ctx.redirect(backToApp(waiting, { error: error.slice(0, 100) }))
        const found = await getSessionFromCtx(ctx)
        // Otherwise any program could send a browser that's already logged in here, and get in without anyone noticing.
        if (!found || Date.now() - new Date(found.session.createdAt).getTime() > JUST_NOW_MS) throw ctx.redirect(backToApp(waiting, { error: "failed" }))
        const code = randomBytes(32).toString("base64url")
        await ctx.context.internalAdapter.createVerificationValue({
          identifier: `mac:${hash(code)}`,
          value: JSON.stringify({ userId: found.user.id, challenge: waiting.challenge }),
          expiresAt: new Date(Date.now() + CODE_MS),
        })
        throw ctx.redirect(backToApp(waiting, { code }))
      }),
      macExchange: createAuthEndpoint("/mac/exchange", { method: "POST", body: z.object({ code: Secret, verifier: Secret }) }, async (ctx) => {
        const refused = () => ctx.error("BAD_REQUEST", { code: "INVALID_CODE", message: "This code has expired or was already used." })
        // Taken out as it's read, so it can't be tried twice.
        const saved = await ctx.context.internalAdapter.consumeVerificationValue(`mac:${hash(ctx.body.code)}`)
        if (!saved || new Date(saved.expiresAt).getTime() < Date.now()) throw refused()
        const { userId, challenge } = JSON.parse(saved.value) as { userId: string; challenge: string }
        const user = hash(ctx.body.verifier) === challenge ? await ctx.context.internalAdapter.findUserById(userId) : null
        if (!user) throw refused()
        // Its own session, so logging out of the app and of the website don't affect each other.
        const session = await ctx.context.internalAdapter.createSession(user.id)
        await setSessionCookie(ctx, { session, user })
        return ctx.json({ ok: true })
      }),
    },
    rateLimit: [{ pathMatcher: (path) => path.startsWith("/mac/"), window: 60, max: 20 }],
  }) satisfies BetterAuthPlugin
