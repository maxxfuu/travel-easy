/** Paying through Stripe: what gives someone a plan, what ends it, and what must not. Stripe itself is a stand-in here. */
import { createHmac } from "node:crypto"
import { eq } from "drizzle-orm"
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import { stripeCustomer, subscription } from "../server/db/schema.js"
import type { Access, Config, PageLink } from "../shared/api.js"
import { browser, getMe, makeApp, newItinerary, ok, PASSWORD, refused, signUp, uid, type Person, type TestApp } from "./helpers.js"

const SECRET = "whsec_for_tests"
const DAY = 86_400_000
const seconds = (ms: number) => Math.floor(ms / 1000)
const inDays = (n: number) => seconds(Date.now() + n * DAY)
const iso = (at: number) => new Date(at * 1000).toISOString()

type Sub = ReturnType<typeof sub>
let t: TestApp
let who: Person
/** Stripe's customers, and what each has. */
let customers: Map<string, { user?: string; subs: Sub[] }>
let sessions: { id: string; customer: string; status: "open" | "complete" | "expired" }[]
let forSale: string[]
let asked: { method: string; path: string; host: string; body: Record<string, string> | null; headers: Headers }[]
let down = false

const missing = () => Response.json({ error: { code: "resource_missing", message: "private details" } }, { status: 404 })
const no = (code?: string) => Response.json({ error: { code, message: "private details" } }, { status: 400 })

function stripe(method: string, path: string, query: URLSearchParams, body: Record<string, string>) {
  const [, id] = /^\/v1\/customers\/([^/]+)$/.exec(path) ?? []
  if (id) {
    if (method === "DELETE") return customers.delete(id) ? Response.json({ id, deleted: true }) : missing()
    return customers.has(id) ? Response.json({ id }) : missing()
  }
  if (path === "/v1/customers") {
    if (body.email?.endsWith("@no-mail.example")) return no("email_invalid")
    const made = `cus_${uid()}`
    customers.set(made, { user: body["metadata[skyhop_user]"], subs: [] })
    return Response.json({ id: made })
  }
  if (path === "/v1/prices") return Response.json({ data: forSale.filter((key) => key === query.get("lookup_keys[]")).map((key) => ({ id: `price_${key}` })) })
  if (path === "/v1/subscriptions") {
    const found = customers.get(query.get("customer")!)
    return found ? Response.json({ data: found.subs }) : missing()
  }
  if (path === "/v1/checkout/sessions" && method === "GET") return Response.json({ data: sessions.filter((s) => s.customer === query.get("customer") && s.status === query.get("status")) })
  if (path === "/v1/checkout/sessions") {
    const made = { id: `cs_${uid()}`, customer: body.customer, status: "open" as const }
    sessions.push(made)
    return Response.json({ ...made, url: "https://stripe.test/checkout" })
  }
  const [, expiring] = /^\/v1\/checkout\/sessions\/([^/]+)\/expire$/.exec(path) ?? []
  const session = sessions.find((s) => s.id === expiring)
  if (session) {
    if (session.status !== "open") return no()
    session.status = "expired"
    return Response.json(session)
  }
  if (path === "/v1/billing_portal/sessions") return Response.json({ url: "https://stripe.test/portal" })
  return missing()
}

beforeAll(async () => {
  t = await makeApp()
})
beforeEach(async () => {
  vi.stubEnv("SKYHOP_PLANS", "on")
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_for_tests")
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", SECRET)
  vi.stubEnv("VERCEL_ENV", "")
  vi.spyOn(console, "error").mockImplementation(() => {})
  customers = new Map()
  sessions = []
  forSale = ["plus-month", "plus-year", "premium-month", "premium-year"]
  asked = []
  down = false
  vi.stubGlobal("fetch", async (url: string, init: RequestInit = {}) => {
    const { host, pathname, searchParams } = new URL(url)
    const method = init.method ?? "GET"
    const body = init.body ? Object.fromEntries(new URLSearchParams(init.body as string)) : null
    asked.push({ method, host, path: pathname, body, headers: new Headers(init.headers) })
    return down ? new Response("private details", { status: 500 }) : stripe(method, pathname, searchParams, body ?? {})
  })
  who = await signUp(t)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function sub(plan: string | null, { ends = inDays(30), ...over }: { ends?: number; status?: string; cancel_at?: number; cancel_at_period_end?: boolean } = {}) {
  return { id: `sub_${uid()}`, status: "active", cancel_at: null as number | null, cancel_at_period_end: false, items: { data: [{ current_period_end: ends, price: { metadata: plan ? { skyhop_plan: plan } : {} } }] }, ...over }
}
/** Makes these all that someone has at Stripe, as a customer we know. */
async function pays(...subs: Sub[]) {
  const [known] = await t.db.select().from(stripeCustomer).where(eq(stripeCustomer.userId, who.id))
  const id = known?.customerId ?? `cus_${uid()}`
  if (!known) await t.db.insert(stripeCustomer).values({ userId: who.id, customerId: id })
  customers.set(id, { user: who.id, subs })
  return id
}
const sign = (body: string, at: number | string, key = SECRET) => createHmac("sha256", key).update(`${at}.${body}`).digest("hex")
/** A message as Stripe sends it: no cookie, no Origin. */
function message(customer: unknown, { key = SECRET, at = Date.now(), more = {}, header }: { key?: string; at?: number; more?: object; header?: (right: string, at: number) => string } = {}) {
  const body = JSON.stringify({ type: "customer.subscription.updated", data: { object: { customer, ...more } } })
  const right = sign(body, seconds(at), key)
  return t.app.request("http://localhost/api/payments/webhook", {
    method: "POST",
    body,
    headers: { "Content-Type": "application/json", "Stripe-Signature": header?.(right, seconds(at)) ?? `t=${seconds(at)},v1=${right}` },
  })
}
const buy = (plan = "plus", every = "month", person = who) => person.post("/payments/checkout", { plan, every })
const made = (path: string) => asked.filter((a) => a.method === "POST" && a.path === path)
const access = async (person = who) => (await getMe(person)).access
const row = async () => (await t.db.select().from(subscription).where(eq(subscription.userId, who.id)))[0]

describe("Stripe's messages", () => {
  test("a payment starts the plan, a cancellation ends it when it's paid until, and the end is the end", async () => {
    expect((await access()).plan).toBe("free")
    const ends = inDays(30)
    const id = await pays(sub("plus", { ends }))
    expect((await message(id)).status).toBe(202)
    expect(await access()).toMatchObject({ plan: "plus", saves: true, paid: true, endsAt: null, renewsAt: iso(ends) })
    await newItinerary(who)
    // Stripe says it in either of these two ways.
    for (const cancelled of [{ cancel_at_period_end: true }, { cancel_at: ends }]) {
      await pays(sub("plus", { ends, ...cancelled }))
      await message(id)
      expect(await access()).toMatchObject({ plan: "plus", saves: true, endsAt: iso(ends), renewsAt: null })
    }
    await pays()
    await message(id)
    expect(await access()).toMatchObject({ plan: "free", saves: false, paid: false })
  })

  test("what a message claims isn't believed", async () => {
    await message(await pays(), { more: { ...sub("premium"), plan: "premium" } })
    expect((await access()).plan).toBe("free")
  })

  test("nobody else can send one", async () => {
    const id = await pays(sub("premium"))
    await refused(message(id, { key: "whsec_another" }), 403)
    await refused(message(id, { at: Date.now() - 10 * 60_000 }), 403)
    await refused(message(id, { at: Date.now() + 10 * 60_000 }), 403)
    await refused(message(id, { header: (right, at) => `t=${at + 1},v1=${right}` }), 403)
    // v0 is Stripe's made-up signature for tests.
    await refused(message(id, { header: (right, at) => `t=${at},v0=${right}` }), 403)
    for (const header of ["", "v1=", "t=,v1=", "t=x,v1=00"]) await refused(message(id, { header: () => header }), 403)
    await refused(message(id, { header: (_, at) => `t=${at},v1=` }), 403)
    await refused(message(id, { header: (right) => `v1=${right}` }), 403)
    await refused(who.post("/payments/webhook", { data: { object: { customer: id } } }), 403)
    expect(await row()).toBeUndefined()
  })

  test("nothing is accepted without a secret", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "")
    await refused(message(await pays(), { key: "" }), 403)
  })

  test("one of several signatures is enough, while the secret is being replaced", async () => {
    const id = await pays(sub("plus"))
    const header = (right: string, at: number) => `t=${at}, v1=${"0".repeat(64)}, v1=${right}, v0=abc, secret=whsec_***, payload=12`
    expect((await message(id, { header })).status).toBe(202)
    expect((await access()).plan).toBe("plus")
  })

  test("the best plan counts, and prices we don't know give nothing", async () => {
    const id = await pays(sub("plus"), sub("premium"), sub("gold"))
    await message(id)
    expect((await access()).plan).toBe("premium")
    await pays(sub("gold"), sub(null), sub("premium-month"))
    await message(id)
    expect((await access()).plan).toBe("free")
  })

  test.each(["past_due", "unpaid", "incomplete", "incomplete_expired", "paused", "canceled"])("a subscription that's %s gives nothing", async (status) => {
    const id = await pays(sub("premium"))
    await message(id)
    await pays(sub("premium", { status }))
    await message(id)
    expect((await access()).plan).toBe("free")
  })

  test("when Stripe doesn't answer, nothing changes and it's asked to send it again", async () => {
    const id = await pays(sub("plus"))
    await message(id)
    down = true
    const answer = await message(id)
    expect(answer.status).toBe(503)
    expect(await answer.text()).not.toContain("private")
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toMatch(/private|cus_|sk_test/)
    expect((await access()).plan).toBe("plus")
  })

  test("one about someone who isn't here is taken, so it isn't sent for ever", async () => {
    for (const customer of ["cus_unknown", null, undefined, { id: "x" }]) expect((await message(customer)).status).toBe(202)
    expect(console.error).not.toHaveBeenCalled()
  })

  test("someone who pays for an account that's gone is noticed", async () => {
    customers.set("cus_left", { subs: [sub("plus")] })
    expect((await message("cus_left")).status).toBe(202)
    expect(console.error).toHaveBeenCalledOnce()
  })

  test("a plan we gave someone stays", async () => {
    await t.db.insert(subscription).values({ userId: who.id, plan: "premium" })
    await message(await pays())
    expect(await access()).toMatchObject({ plan: "premium", paid: false })
  })
})

describe("when a message never comes", () => {
  const late = (days: number) => t.db.insert(subscription).values({ userId: who.id, plan: "plus", stripeId: "x", renewsAt: new Date(Date.now() - days * DAY) })

  test("a renewal is asked about", async () => {
    await late(1)
    await pays(sub("plus"))
    expect(await access()).toMatchObject({ plan: "plus" })
    expect((await row()).renewsAt!.getTime()).toBeGreaterThan(Date.now())
  })

  test("a plan that wasn't renewed ends", async () => {
    await late(1)
    await pays()
    expect((await access()).plan).toBe("free")
  })

  test("and also when Stripe can't be reached, a few days later", async () => {
    await late(1)
    await pays(sub("plus"))
    down = true
    expect((await access()).plan).toBe("plus")
    await t.db.update(subscription).set({ renewsAt: new Date(Date.now() - 4 * DAY) }).where(eq(subscription.userId, who.id))
    expect((await access()).plan).toBe("free")
    expect((await who.post("/itineraries", { id: uid(), name: "New" })).status).toBe(402)
  })
})

describe("buying", () => {
  test("goes to a page for that plan, for the person who's logged in", async () => {
    const more = { customer: "cus_someone", "line_items[0][price]": "price_cheap", unit_amount: 1, discounts: [{ coupon: "x" }], success_url: "https://evil.example" }
    expect(await ok<PageLink>(who.post("/payments/checkout", { plan: "plus", every: "year", ...more }))).toEqual({ url: "https://stripe.test/checkout" })
    const [[id, customer]] = customers
    expect(customer.user).toBe(who.id)
    expect(made("/v1/customers")[0].body).toEqual({ name: "Test person", email: who.email, "metadata[skyhop_user]": who.id })
    const { host, body, headers } = asked.at(-1)!
    expect(host).toBe("api.stripe.com")
    expect(headers.get("Authorization")).toBe("Bearer sk_test_for_tests")
    expect(headers.get("Stripe-Version")).toMatch(/^20\d\d-\d\d-\d\d\./)
    expect(body).toEqual({
      mode: "subscription",
      "managed_payments[enabled]": "true",
      customer: id,
      client_reference_id: who.id,
      "line_items[0][price]": "price_plus-year",
      "line_items[0][quantity]": "1",
      allow_promotion_codes: "true",
      payment_method_collection: "if_required",
      success_url: "http://localhost/app?paid",
      cancel_url: "http://localhost/app",
    })
    // Opening the page, or coming back from it, isn't paying.
    expect(await ok<Access>(who.post("/payments/check", {}))).toMatchObject({ plan: "free", saves: false })
  })

  test("an address Stripe doesn't take isn't in the way", async () => {
    const odd = await signUp(t, `${uid()}@no-mail.example`)
    expect(await ok<PageLink>(buy("plus", "month", odd))).toEqual({ url: "https://stripe.test/checkout" })
    expect(made("/v1/customers").at(-1)!.body).toEqual({ name: "Test person", "metadata[skyhop_user]": odd.id })
  })

  test("only the newest payment page works, so nobody pays twice", async () => {
    await ok(buy())
    await ok(buy("premium"))
    expect(customers.size).toBe(1)
    expect(sessions.map((s) => s.status)).toEqual(["expired", "open"])
  })

  test("also when two are asked for at once", async () => {
    await Promise.all([buy(), buy("premium"), buy("plus", "year")].map((r) => ok(r)))
    expect(customers.size).toBe(1)
    expect(sessions.filter((s) => s.status === "open")).toHaveLength(1)
  })

  test("someone else's payment page stays open", async () => {
    await ok(buy())
    await ok(buy("plus", "month", await signUp(t)))
    expect(sessions.map((s) => s.status)).toEqual(["open", "open"])
  })

  // Stripe goes on trying to charge the ones that are late.
  test.each(["active", "trialing", "past_due", "unpaid", "paused"])("someone whose subscription is %s changes that one instead of buying a second", async (status) => {
    await pays(sub("plus", { status }))
    expect(await ok<PageLink>(buy("premium"))).toEqual({ url: "https://stripe.test/portal" })
    expect(made("/v1/checkout/sessions")).toEqual([])
  })

  test.each(["incomplete", "incomplete_expired"])("one that never started (%s) isn't in the way", async (status) => {
    await pays(sub("plus", { status }))
    expect(await ok<PageLink>(buy())).toEqual({ url: "https://stripe.test/checkout" })
  })

  test("someone Stripe deleted becomes a new customer", async () => {
    const old = await pays()
    customers.delete(old)
    await ok(buy())
    const [known] = await t.db.select().from(stripeCustomer).where(eq(stripeCustomer.userId, who.id))
    expect(known.customerId).not.toBe(old)
    expect(customers.has(known.customerId)).toBe(true)
  })

  test("a price that isn't there sells nothing", async () => {
    forSale = ["plus-month"]
    await refused(buy("premium"), 503)
    expect(sessions).toEqual([])
  })

  test("looking right after paying doesn't wait for the message", async () => {
    await pays(sub("premium"))
    expect(await ok<Access>(who.post("/payments/check", {}))).toMatchObject({ plan: "premium", saves: true, paid: true, sky: null })
  })

  test.each([{ plan: "free", every: "month" }, { plan: "plus", every: "day" }, { plan: "gold", every: "month" }, {}])("refuses %o", async (body) => {
    await refused(who.post("/payments/checkout", body), 400)
  })

  test("the portal is only ever their own", async () => {
    const id = await pays(sub("plus"))
    await ok(who.post("/payments/portal", { customer: "cus_someone" }))
    expect(asked.at(-1)!.body).toEqual({ customer: id, return_url: "http://localhost/app?managed" })
  })

  test("there's no portal for someone who never bought anything", async () => {
    await refused(who.post("/payments/portal", {}), 503)
    expect(asked).toEqual([])
  })

  test.each([
    ["the plans are off", { SKYHOP_PLANS: "" }],
    ["there's no key", { STRIPE_SECRET_KEY: "" }],
    ["there's no secret", { STRIPE_WEBHOOK_SECRET: " " }],
    ["the key is the public one", { STRIPE_SECRET_KEY: "pk_live_x" }],
    ["the two are swapped", { STRIPE_SECRET_KEY: SECRET, STRIPE_WEBHOOK_SECRET: "sk_test_for_tests" }],
    ["test cards would work on the live site", { VERCEL_ENV: "production" }],
    ["the same with a restricted key", { VERCEL_ENV: "production", STRIPE_SECRET_KEY: "rk_test_x" }],
  ])("isn't possible when %s", async (_, env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    expect((await ok<Config>(browser(t).get("/config"))).payments).toBe(false)
    await refused(buy(), 503)
    expect(asked).toEqual([])
  })

  test.each([{}, { VERCEL_ENV: "production", STRIPE_SECRET_KEY: "sk_live_x" }, { VERCEL_ENV: "production", STRIPE_SECRET_KEY: " rk_live_x " }])("is possible with %o", async (env) => {
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value)
    expect((await ok<Config>(browser(t).get("/config"))).payments).toBe(true)
  })
})

describe("deleting an account", () => {
  const leave = (password = PASSWORD) => who.post("/auth/delete-user", { password })

  test("stops the subscription first", async () => {
    const id = await pays(sub("plus"))
    await ok(leave())
    expect(customers.has(id)).toBe(false)
  })

  test("also removes someone who only opened the payment page", async () => {
    await ok(buy())
    await ok(leave())
    expect(customers.size).toBe(0)
  })

  test("doesn't happen while it can't be stopped", async () => {
    await pays(sub("plus"))
    down = true
    expect((await leave()).status).toBe(503)
    down = false
    expect((await getMe(who)).user.id).toBe(who.id)
  })

  test("a wrong password stops nothing", async () => {
    const id = await pays(sub("plus"))
    expect((await leave("not the password")).status).toBe(400)
    expect(customers.has(id)).toBe(true)
  })

  test("works for someone who never paid, without asking Stripe", async () => {
    await ok(leave())
    expect(asked).toEqual([])
  })
})
