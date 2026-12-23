import { createHmac } from "node:crypto"
import { and, eq, gt, isNull, or } from "drizzle-orm"
import { createMiddleware } from "hono/factory"
import type { Access, Plan } from "../shared/api.js"
import type { Db } from "./db/client.js"
import { subscription } from "./db/schema.js"
import { ApiFailure, type Env } from "./http.js"
import { countOf, countOne, today, uncountOne } from "./usage.js"

/**
 * What each plan allows. The server decides it for every request from its own tables: nothing the browser sends has a say,
 * and what the app hides or shows is only a courtesy. Prices and promises are in src/landing/pricing.tsx.
 */
const PLANS: Record<Plan, { saves: boolean; /** Questions for Sky. Null: as many as they like. */ sky: { max: number; per: "once" | "month" } | null }> = {
  free: { saves: false, sky: { max: 1, per: "once" } },
  plus: { saves: true, sky: { max: 100, per: "month" } },
  premium: { saves: true, sky: null },
}

/** Until the plans start, everyone can save and ask this much. */
const BEFORE = { saves: true, sky: { max: 30, per: "day" } } as const
/** For every plan, also Premium. Nobody types this fast: it stops programs, which would cost a lot very quickly. */
const PER_HOUR = 60
/** Free tries from one network in a day. Someone could otherwise make account after account. */
const TRIES_PER_NETWORK = 5

const NO_SAVING = "Your plan doesn't save trips. Get Plus or Premium to keep this one."
const TRIED = "You've used your free try with Sky. Get Plus or Premium to keep asking."
const MONTH_USED = "You've reached this month's limit for Sky. It starts again next month, and Premium has no limit."
const DAY_USED = "That's a lot of questions for one day. Try again tomorrow."
const HOUR_USED = "That's a lot of questions in one hour. Try again a little later."
const NETWORK_USED = "Too many free tries from this network today. Try again tomorrow."

/** SKYHOP_PLANS turns the plans on. Anything that isn't clearly "off" does, so a typing mistake never gives them away. */
const plansOn = () => !["", "off", "false", "no", "0"].includes((process.env.SKYHOP_PLANS ?? "").trim().toLowerCase())

/** Without a row, or once it has ended, someone is on Free. */
async function planOf(db: Db, userId: string): Promise<{ plan: Plan; endsAt: Date | null }> {
  const [found] = await db
    .select({ plan: subscription.plan, endsAt: subscription.endsAt })
    .from(subscription)
    .where(and(eq(subscription.userId, userId), or(isNull(subscription.endsAt), gt(subscription.endsAt, new Date()))))
  return found ?? { plan: "free", endsAt: null }
}

/** Only the server can make or recognise these, so the table doesn't say whose address it was. */
const scrambled = (what: string, value: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET || "only-for-development").update(`${what}:${value}`).digest("base64url")

/** The inbox behind an address: "Ann.B+trip@gmail.com" and "annb@gmail.com" are the same one. */
function inbox(email: string) {
  const [, name, host] = /^(.*)@([^@]*)$/.exec(email.toLowerCase()) ?? ["", email.toLowerCase(), ""]
  const plain = name.replace(/(?!^)\+.*$/, "")
  return host === "gmail.com" || host === "googlemail.com" ? `${plain.replaceAll(".", "")}@gmail.com` : `${plain}@${host}`
}

/** One home or phone gets a whole block of IPv6 addresses, so only its first half counts. */
function network(ip: string) {
  if (!ip.includes(":") || ip.includes(".")) return ip
  const [start, end] = ip.split("::")
  const [first, last] = [start, end].map((part) => (part ? part.split(":") : []))
  const groups = end === undefined ? first : [...first, ...Array<string>(Math.max(0, 8 - first.length - last.length)).fill("0"), ...last]
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "").toLowerCase()).join(":")
}

type Person = { id: string; email: string }

/** Where someone's questions are counted. A free try goes by address, so deleting the account doesn't bring it back. */
function skyCounter(who: Person, per: "once" | "day" | "month") {
  if (per === "once") return { key: `sky-try:${scrambled("inbox", inbox(who.email))}`, period: "once" }
  return { key: `sky:${who.id}`, period: per === "day" ? today() : today().slice(0, 7), userId: who.id }
}

async function rulesFor(db: Db, userId: string) {
  if (!plansOn()) return { plan: null, endsAt: null, ...BEFORE }
  const { plan, endsAt } = await planOf(db, userId)
  return { plan, endsAt, ...PLANS[plan] }
}

/** What the app shows. It's worked out again for each request that needs it. */
export async function accessOf(db: Db, who: Person): Promise<Access> {
  const { plan, endsAt, saves, sky } = await rulesFor(db, who.id)
  return {
    plan,
    endsAt: endsAt?.toISOString() ?? null,
    saves,
    sky: sky && { max: sky.max, per: sky.per, left: Math.max(0, sky.max - (await countOf(db, skyCounter(who, sky.per)))) },
  }
}

/**
 * Lets only plans that save change trips. Reading and deleting whole ones always works, so nobody loses what they saved
 * before their plan ended. Everything else is refused, also what's added here later.
 */
export const requireSaving = createMiddleware<Env>(async (c, next) => {
  const { method, path } = c.req
  const isAllowed = method === "GET" || method === "HEAD" || (method === "DELETE" && /^\/api\/itineraries\/[^/]+$/.test(path))
  if (!isAllowed && !(await rulesFor(c.var.db, c.var.user.id)).saves) throw new ApiFailure("plan_required", NO_SAVING)
  await next()
})

/** Counts a question for Sky, or refuses it. Gives back how to undo that, for when Sky couldn't answer. */
export async function spendQuestion(db: Db, who: Person, ip: string): Promise<() => Promise<void>> {
  // First, and never given back, so asking again and again after a refusal or an error stops too.
  if (!(await countOne(db, { key: `sky-hour:${who.id}`, period: new Date().toISOString().slice(0, 13), userId: who.id }, PER_HOUR))) throw new ApiFailure("limit_reached", HOUR_USED)
  const { sky } = await rulesFor(db, who.id)
  if (!sky) return async () => {}
  const counter = skyCounter(who, sky.per)
  if (!(await countOne(db, counter, sky.max))) {
    if (sky.per === "once") throw new ApiFailure("plan_required", TRIED)
    throw new ApiFailure("limit_reached", sky.per === "month" ? MONTH_USED : DAY_USED)
  }
  const undo = async () => void (await uncountOne(db, counter))
  if (sky.per === "once" && ip && !(await countOne(db, { key: `sky-network:${scrambled("network", network(ip))}`, period: today() }, TRIES_PER_NETWORK))) {
    await undo()
    throw new ApiFailure("limit_reached", NETWORK_USED)
  }
  return undo
}
