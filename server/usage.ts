import { createHmac } from "node:crypto"
import { and, eq, gt, lt, or, sql } from "drizzle-orm"
import type { Db } from "./db/client.js"
import { usage } from "./db/schema.js"
import { ApiFailure } from "./http.js"

/** What's counted, for whom, and until when: a day, a month or "once". */
type Counter = { key: string; period: string; /** Counted for an account, and deleted with it. */ userId?: string }

export const DAY_MS = 86_400_000

/**
 * Counts one more, unless that goes over `max`. The database does both in one step, so many requests at once can't get
 * past it, whichever server each of them reaches.
 */
export async function countOne(db: Db, { key, period, userId }: Counter, max: number): Promise<boolean> {
  const counted = await db
    .insert(usage)
    .values({ key, period, userId, count: 1 })
    .onConflictDoUpdate({ target: [usage.key, usage.period], set: { count: sql`${usage.count} + 1`, at: new Date() }, setWhere: lt(usage.count, max) })
    .returning({ count: usage.count })
  // Now and then, what's too old to matter goes.
  if (Math.random() < 0.01) await forgetOld(db)
  return counted.length > 0
}

/** Takes one back, when they got nothing for it. */
export const uncountOne = (db: Db, { key, period }: Counter) =>
  db.update(usage).set({ count: sql`${usage.count} - 1` }).where(and(eq(usage.key, key), eq(usage.period, period), gt(usage.count, 0)))

export async function countOf(db: Db, { key, period }: Counter): Promise<number> {
  const [found] = await db.select({ count: usage.count }).from(usage).where(and(eq(usage.key, key), eq(usage.period, period)))
  return found?.count ?? 0
}

/** Counts are kept for two months, and who had their free try for a year. */
export const forgetOld = (db: Db, now = Date.now()) =>
  db.delete(usage).where(or(lt(usage.at, new Date(now - 366 * DAY_MS)), and(lt(usage.at, new Date(now - 62 * DAY_MS)), sql`${usage.period} <> 'once'`)))

export const today = (now = new Date()) => now.toISOString().slice(0, 10)

/** Only the server can make or recognise these, so the table doesn't say whose address it was. */
export const scrambled = (what: string, value: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET || "only-for-development").update(`${what}:${value}`).digest("base64url")

/** The inbox behind an address: "Ann.B+trip@gmail.com" and "annb@gmail.com" are the same one. */
export function inbox(email: string) {
  const [, name, host] = /^(.*)@([^@]*)$/.exec(email.toLowerCase()) ?? ["", email.toLowerCase(), ""]
  const plain = name.replace(/(?!^)\+.*$/, "")
  return host === "gmail.com" || host === "googlemail.com" ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${host}`
}

/** For what everyone shares: accounts are easy to make, so a limit for each doesn't add up to one. */
export function sharedLimit(what: string, perDay: number, message: string) {
  return async (db: Db) => {
    if (!(await countOne(db, { key: `${what}-everyone`, period: today() }, perDay))) throw new ApiFailure("limit_reached", message)
  }
}

/** So nobody spends what everyone shares. */
export function dailyLimit(what: string, perDay: number, message: string) {
  return async (db: Db, userId: string) => {
    if (!(await countOne(db, { key: `${what}:${userId}`, period: today(), userId }, perDay))) throw new ApiFailure("limit_reached", message)
  }
}
