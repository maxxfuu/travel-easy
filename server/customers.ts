import { eq } from "drizzle-orm"
import type { Db, Tx } from "./db/client.js"
import { stripeCustomer } from "./db/schema.js"
import { lockUser } from "./session.js"
import { checkoutPage, closeCheckouts, deleteCustomer, hasSubscription, isCustomer, newCustomer, portalPage, priceFor, unavailable } from "./stripe.js"

// Who someone is at Stripe. Its own search can lag behind, so what counts is what's written down here, before they can pay.

export async function customerOf(db: Db | Tx, userId: string): Promise<string | null> {
  const [found] = await db.select({ id: stripeCustomer.customerId }).from(stripeCustomer).where(eq(stripeCustomer.userId, userId))
  return found?.id ?? null
}

export async function userOf(db: Db, customerId: string): Promise<string | null> {
  const [found] = await db.select({ id: stripeCustomer.userId }).from(stripeCustomer).where(eq(stripeCustomer.customerId, customerId))
  return found?.id ?? null
}

type Who = { id: string; name: string; email: string }

/** Two at once wait for each other, so nobody becomes two customers. */
const becomeCustomer = (db: Db, who: Who) =>
  db.transaction(async (tx) => {
    await lockUser(tx, who.id)
    const known = await customerOf(tx, who.id)
    if (known && (await isCustomer(known))) return known
    const customerId = await newCustomer(who)
    await tx.insert(stripeCustomer).values({ userId: who.id, customerId }).onConflictDoUpdate({ target: stripeCustomer.userId, set: { customerId } })
    return customerId
  })

/**
 * Where someone goes to buy a plan. Whoever has one changes that instead, and only the newest payment page works, so
 * nobody can end up paying for two.
 */
export async function pageToBuy(db: Db, who: Who, { plan, every, site }: { plan: "plus" | "premium"; every: "month" | "year"; site: string }) {
  const price = await priceFor(plan, every)
  // Saved before there's a page, so whatever happens next, deleting the account also removes them at Stripe.
  const customerId = await becomeCustomer(db, who)
  return db.transaction(async (tx) => {
    await lockUser(tx, who.id)
    // In this order: once the others are closed, no new subscription can appear.
    await closeCheckouts(customerId)
    if (await hasSubscription(customerId)) return portalPage(customerId, site)
    return checkoutPage({ customerId, userId: who.id, price, site })
  })
}

export async function pageToManage(db: Db, userId: string, site: string) {
  const customerId = await customerOf(db, userId)
  if (!customerId) throw unavailable()
  return portalPage(customerId, site)
}

export async function forgetCustomer(db: Db, userId: string) {
  const customerId = await customerOf(db, userId)
  if (customerId) await deleteCustomer(customerId)
}
