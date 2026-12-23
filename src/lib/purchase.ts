import type { Access, StartCheckout } from "@shared/api"
import type { z } from "zod"
import { checkPlan, getConfig, startCheckout } from "./api"

// Someone who picks a plan on the landing page goes to Stripe's payment page once they're logged in, and comes back to the planner.

export type Purchase = z.infer<typeof StartCheckout>

const KEY = "skyhop:purchase"
/** Where a plan's button goes. Someone who's logged in already passes straight through. */
export const purchaseLink = ({ plan, every }: Purchase) => `/login?plan=${plan}-${every}#signup`

export function readPurchase(text: string | null): Purchase | null {
  const [, plan, every] = /^(plus|premium)-(month|year)$/.exec(text ?? "") ?? []
  return plan ? ({ plan, every } as Purchase) : null
}
/** Kept in this tab while they log in, which can lead past Google or Apple. */
export const keepPurchase = (to: Purchase | null) => (to ? sessionStorage.setItem(KEY, `${to.plan}-${to.every}`) : sessionStorage.removeItem(KEY))

/** Goes to a page at Stripe. Doesn't finish: the browser is leaving. */
export function leaveTo(url: string): Promise<never> {
  // Back would show this page as it was left, still busy.
  addEventListener("pageshow", (e) => e.persisted && location.reload())
  location.assign(url)
  return new Promise(() => {})
}

/** Takes them to pay for the plan they picked, once. Does nothing until plans can be bought. */
export async function goPay() {
  const wanted = readPurchase(sessionStorage.getItem(KEY))
  if (!wanted) return
  keepPurchase(null)
  if ((await getConfig()).payments) await leaveTo((await startCheckout(wanted)).url)
}

const TRIES = 8

/** What their plan is now, for someone who comes back from Stripe. Null if they don't, or if Stripe needs longer. */
export async function planAfterStripe(before: Access): Promise<{ access: Access; isNew: boolean } | "waiting" | null> {
  const params = new URLSearchParams(location.search)
  const paid = params.has("paid")
  if (!paid && !params.has("managed")) return null
  // Only once, not again after a reload.
  history.replaceState(history.state, "", location.pathname + location.hash)
  for (let i = 0; i < TRIES; i++) {
    const access = await checkPlan().catch(() => null)
    // Paying always ends in a plan. Managing one can also end it.
    if (access && (!paid || access.paid)) return { access, isNew: access.plan !== before.plan || (paid && !before.paid) }
    if (!paid) return null
    await new Promise((done) => setTimeout(done, 1500))
  }
  return "waiting"
}
