import { createHmac, timingSafeEqual } from "node:crypto"
import { ApiFailure } from "./http.js"

// Stripe (https://stripe.com) takes the payments, as the seller: that's its "Managed Payments". People pay on its own page,
// so no card ever reaches us. Which Stripe customer someone is, is in our database: see customers.ts.
// The price to sell is found by its lookup key: "plus-month", "plus-year", "premium-month" or "premium-year".

const HOST = "https://api.stripe.com"
/** What Stripe answers changes with this, so it's fixed. Managed Payments needs 2025-03-31.basil or later. */
const VERSION = "2026-12-16.endive"
const NOT_ANSWERING = "Payments aren't available right now. Try again in a few minutes."

/** A setting without the spaces a paste may bring along. */
const setting = (name: string) => process.env[name]?.trim() ?? ""

/** Null when payments aren't set up. */
function connection() {
  const [key, secret] = [setting("STRIPE_SECRET_KEY"), setting("STRIPE_WEBHOOK_SECRET")]
  const mode = /^[sr]k_(test|live)_./.exec(key)?.[1]
  if (!mode || !/^whsec_./.test(secret)) return null
  // Test cards work with a test key, so on the live site it would give everyone Premium for nothing.
  if (mode === "test" && process.env.VERCEL_ENV === "production") return null
  return { key, secret }
}

export const canPay = () => connection() !== null

export const unavailable = () => new ApiFailure("unavailable", NOT_ANSWERING)

/** Asks Stripe. Null when what's asked for isn't there, or it won't take the address. What it answers is never passed on or logged: it's about a person. */
async function ask<T>(method: "GET" | "POST" | "DELETE", path: string, params: Record<string, string> = {}): Promise<T | null> {
  const to = connection()
  if (!to) throw unavailable()
  const fields = new URLSearchParams(params)
  const inUrl = method !== "POST" && fields.size > 0
  let res: Response
  let answer: unknown
  try {
    res = await fetch(`${HOST}/v1${path}${inUrl ? `?${fields}` : ""}`, {
      method,
      headers: { Authorization: `Bearer ${to.key}`, "Stripe-Version": VERSION, ...(method === "POST" && { "Content-Type": "application/x-www-form-urlencoded" }) },
      body: method === "POST" ? fields.toString() : undefined,
      signal: AbortSignal.timeout(8000),
    })
    answer = await res.json()
  } catch (e) {
    console.error("stripe: no answer.", method, (e as Error).name)
    throw unavailable()
  }
  if (res.ok) return answer as T
  const code = (answer as { error?: { code?: unknown } } | null)?.error?.code
  if (res.status === 404 || code === "resource_missing" || code === "email_invalid") return null
  console.error("stripe: refused.", method, path.split("/")[1], res.status)
  throw unavailable()
}

const customer = (id: string) => `/customers/${encodeURIComponent(id)}`

type Who = { id: string; name: string; email: string }

/** Makes them a customer. Stripe refuses an address it can't use. Then they fill one in on its page. */
export async function newCustomer(who: Who) {
  const fields = { name: who.name, "metadata[skyhop_user]": who.id }
  const made = (await ask<{ id: string }>("POST", "/customers", { ...fields, email: who.email })) ?? (await ask<{ id: string }>("POST", "/customers", fields))
  if (!made) throw unavailable()
  return made.id
}

/** Stripe deletes a customer who asks it to. They can still buy a plan here, as a new one. */
export async function isCustomer(id: string) {
  const found = await ask<{ deleted?: boolean }>("GET", customer(id))
  return found !== null && !found.deleted
}

/** Stops their subscriptions at once and removes them as a customer, for when the account goes. An open payment page stops working too. */
export const deleteCustomer = (id: string) => ask("DELETE", customer(id))

export type Paid = { id: string; plan: "plus" | "premium"; /** Set when they cancelled. */ endsAt: Date | null; renewsAt: Date | null }
type Item = { current_period_end: number; price: { metadata: Record<string, string> } }
type Subscription = { id: string; status: string; cancel_at: number | null; cancel_at_period_end: boolean; items: { data: Item[] } }

/** All that haven't ended, also those whose last payment failed. */
async function subscriptions(customerId: string) {
  const found = await ask<{ data: Subscription[] }>("GET", "/subscriptions", { customer: customerId, limit: "100" })
  return found?.data ?? []
}

/**
 * What someone is paying for right now, best first. A renewal that failed doesn't count: Stripe tries again. The plan is
 * in the price's metadata, not its lookup key, which moves to the new price when a price changes.
 */
export async function paidBy(customerId: string): Promise<Paid | null> {
  const paid = (await subscriptions(customerId)).flatMap((s): Paid[] => {
    if (s.status !== "active" && s.status !== "trialing") return []
    return s.items.data.flatMap((item): Paid[] => {
      const plan = item.price.metadata.skyhop_plan
      if (plan !== "plus" && plan !== "premium") return []
      const ends = s.cancel_at ?? (s.cancel_at_period_end ? item.current_period_end : null)
      return [{ id: s.id, plan, endsAt: ends ? new Date(ends * 1000) : null, renewsAt: ends ? null : new Date(item.current_period_end * 1000) }]
    })
  })
  return paid.find((p) => p.plan === "premium") ?? paid[0] ?? null
}

/**
 * Whether they have a subscription already, also one whose payment failed: Stripe goes on trying to charge it, so buying
 * another would make them pay twice. One that never started ("incomplete") ends by itself.
 */
export const hasSubscription = async (customerId: string) => (await subscriptions(customerId)).some((s) => !["incomplete", "incomplete_expired", "canceled"].includes(s.status))

/** Closes payment pages they left open in another tab. Fails if one is being paid at this moment. */
export async function closeCheckouts(customerId: string) {
  const open = await ask<{ data: { id: string }[] }>("GET", "/checkout/sessions", { customer: customerId, status: "open", limit: "100" })
  await Promise.all((open?.data ?? []).map(({ id }) => ask("POST", `/checkout/sessions/${encodeURIComponent(id)}/expire`)))
}

/** The price that's for sale now. */
export async function priceFor(plan: "plus" | "premium", every: "month" | "year") {
  const found = await ask<{ data: { id: string }[] }>("GET", "/prices", { "lookup_keys[]": `${plan}-${every}`, active: "true", limit: "1" })
  if (!found?.data[0]) {
    console.error(`stripe: there's no price with the lookup key ${plan}-${every}.`)
    throw unavailable()
  }
  return found.data[0].id
}

/** The address of a page where they can pay. What it costs comes from Stripe, never from the browser. */
export async function checkoutPage({ customerId, userId, price, site }: { customerId: string; userId: string; price: string; site: string }) {
  const made = await ask<{ url: string }>("POST", "/checkout/sessions", {
    mode: "subscription",
    "managed_payments[enabled]": "true",
    customer: customerId,
    client_reference_id: userId,
    "line_items[0][price]": price,
    "line_items[0][quantity]": "1",
    allow_promotion_codes: "true",
    // No card for a code that makes it free.
    payment_method_collection: "if_required",
    success_url: `${site}/app?paid`,
    cancel_url: `${site}/app`,
  })
  if (!made) throw unavailable()
  return made.url
}

/** The address of Stripe's page for changing plan or card, cancelling, and invoices. It signs them in, so it's never kept. */
export async function portalPage(customerId: string, site: string) {
  const made = await ask<{ url: string }>("POST", "/billing_portal/sessions", { customer: customerId, return_url: `${site}/app?managed` })
  if (!made) throw unavailable()
  return made.url
}

const FIVE_MINUTES = 5 * 60

/** Whether Stripe sent this: signed with our secret, and just now. See https://docs.stripe.com/webhooks?verify=verify-manually */
export function isFromStripe(header: string, body: string, now = Date.now()) {
  const secret = connection()?.secret
  const parts = header.split(",").map((part) => part.trim().split("="))
  const at = parts.find(([name]) => name === "t")?.[1] ?? ""
  if (!secret || !/^\d+$/.test(at) || Math.abs(now / 1000 - Number(at)) > FIVE_MINUTES) return false
  const right = createHmac("sha256", secret).update(`${at}.${body}`).digest()
  // While a secret is being replaced, there's one signature for each.
  return parts.some(([name, value = ""]) => {
    const given = Buffer.from(value, "hex")
    return name === "v1" && given.length === right.length && timingSafeEqual(given, right)
  })
}
