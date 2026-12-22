import { createHash, randomBytes } from "node:crypto"
import { eq } from "drizzle-orm"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import { session, user, verification } from "../server/db/schema.js"
import { browser, getMe, makeApp, ok, refused, signUp, uid, type Browser, type TestApp } from "./helpers.js"

const PORT = "49152"
const secret = () => randomBytes(32).toString("base64url")

/** One attempt by the Mac app. */
function attempt() {
  const verifier = secret()
  const waiting = { challenge: createHash("sha256").update(verifier).digest("base64url"), port: PORT, id: secret() }
  return { verifier, waiting, home: `http://127.0.0.1:${PORT}/${waiting.id}` }
}
const query = (values: Record<string, string>) => new URLSearchParams(values).toString()
const place = (res: Response) => new URL(res.headers.get("location")!, "http://localhost")

let t: TestApp
/** Who Google says it is. */
let email: string
beforeEach(async () => {
  vi.stubEnv("GOOGLE_CLIENT_ID", "client")
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret")
  email = `${uid()}@example.com`
  const part = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url")
  vi.stubGlobal("fetch", async () => {
    const claims = { iss: "https://accounts.google.com", aud: "client", sub: `g-${email}`, email, email_verified: true, name: "Owner" }
    return Response.json({ access_token: "a", token_type: "Bearer", expires_in: 3600, id_token: `${part({ alg: "RS256" })}.${part(claims)}.x` })
  })
  t = await makeApp()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

/** From the app's button to where the browser ends up. */
async function viaGoogle(b: Browser, waiting: Record<string, string>, answer = "code=x") {
  const google = place(await b.get(`/auth/mac/start?${query({ ...waiting, provider: "google" })}`))
  expect(google.host).toBe("accounts.google.com")
  const back = await b.get(`/auth/callback/google?${answer}&state=${google.searchParams.get("state")}`)
  expect(back.status).toBe(302)
  const finish = place(back)
  expect(finish.pathname).toBe("/api/auth/mac/finish")
  return place(await b.get(finish.pathname.slice(4) + finish.search))
}
const codeFrom = (url: URL) => url.searchParams.get("code")!

describe("signing in to the Mac app through the browser", () => {
  test("gives the app its own session", async () => {
    const { verifier, waiting, home } = attempt()
    const web = browser(t)
    const end = await viaGoogle(web, waiting)
    expect(end.origin + end.pathname).toBe(home)
    const app = browser(t)
    const res = await app.post("/auth/mac/exchange", { code: codeFrom(end), verifier })
    expect(await res.clone().text()).not.toContain([...app.cookies.values()][0].split(".")[0])
    expect(await ok(res)).toEqual({ ok: true })
    expect((await getMe(app)).user.email).toBe(email)
    await ok(app.post("/auth/sign-out", {}))
    await refused(app.get("/me"), 401)
    expect((await getMe(web)).user.email).toBe(email)
  })

  test("a code works once, only with the app's secret, and not for long", async () => {
    const web = browser(t)
    const first = attempt()
    const code = codeFrom(await viaGoogle(web, first.waiting))
    const app = browser(t)
    expect((await app.post("/auth/mac/exchange", { code, verifier: secret() })).status).toBe(400)
    // The wrong guess used it up.
    expect((await app.post("/auth/mac/exchange", { code, verifier: first.verifier })).status).toBe(400)

    const second = attempt()
    const used = codeFrom(await viaGoogle(web, second.waiting))
    await ok(browser(t).post("/auth/mac/exchange", { code: used, verifier: second.verifier }))
    expect((await app.post("/auth/mac/exchange", { code: used, verifier: second.verifier })).status).toBe(400)

    const third = attempt()
    const late = codeFrom(await viaGoogle(web, third.waiting))
    expect(JSON.stringify(await t.db.select().from(verification))).not.toContain(late)
    await t.db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) })
    expect((await app.post("/auth/mac/exchange", { code: late, verifier: third.verifier })).status).toBe(400)
    expect(app.cookies.size).toBe(0)
  })

  test("a deleted account's code is refused", async () => {
    const { verifier, waiting } = attempt()
    const code = codeFrom(await viaGoogle(browser(t), waiting))
    await t.db.delete(user).where(eq(user.email, email))
    expect((await browser(t).post("/auth/mac/exchange", { code, verifier })).status).toBe(400)
  })

  test("being logged in on the website already isn't enough", async () => {
    const who = await signUp(t)
    await t.db.update(session).set({ createdAt: new Date(Date.now() - 5 * 60_000) }).where(eq(session.userId, who.id))
    for (const b of [who, browser(t)]) {
      const { waiting, home } = attempt()
      expect(place(await b.get(`/auth/mac/finish?${query(waiting)}`)).href).toBe(`${home}?error=failed`)
    }
  })

  test("the app hears when it didn't work", async () => {
    const { waiting, home } = attempt()
    expect((await viaGoogle(browser(t), waiting, "error=access_denied")).href).toBe(`${home}?error=access_denied`)
    const apple = await browser(t).get(`/auth/mac/start?${query({ ...waiting, provider: "apple" })}`)
    expect(place(apple).href).toBe(`${home}?error=not_set_up`)
    // Someone else made an account with this address and a password.
    await signUp(t, email)
    expect((await viaGoogle(browser(t), waiting)).searchParams.get("error")).toBe("account_not_linked")
  })

  test("only ever sends anyone to their own computer", async () => {
    const { waiting } = attempt()
    const bad = [{ port: "80" }, { port: "99999" }, { port: "1@evil.example" }, { id: "short" }, { id: "../../../../evil.example" }, { challenge: "x" }]
    for (const over of bad)
      for (const page of ["start", "finish"]) {
        const res = await browser(t).get(`/auth/mac/${page}?${query({ ...waiting, provider: "google", ...over })}`)
        expect(res.status, `${page} ${JSON.stringify(over)}`).toBe(400)
      }
    expect((await browser(t).get(`/auth/mac/start?${query({ ...waiting, provider: "github" })}`)).status).toBe(400)
  })
})
