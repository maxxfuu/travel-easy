import { createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import { z } from "zod"
import type { AskSky } from "../shared/api.js"
import type { Db } from "./db/client.js"
import { ApiFailure } from "./http.js"
import { countOne } from "./usage.js"

/**
 * When Sky has the app do something, the same question comes back with the result. That isn't another question, so it
 * mustn't count as one. The pass that proves it is signed, only good for that person and question, and only once.
 */
const Leg = z.object({ id: z.string(), user: z.string(), question: z.string(), /** Which this is, from 1. */ leg: z.number(), /** Rounds that were used up. */ rounds: z.number(), /** How much was taken out of the trip. */ taken: z.number(), until: z.number() })
export type Leg = Pick<z.output<typeof Leg>, "id" | "leg" | "rounds" | "taken">

/** Working out where to stay across a region takes the longest. */
const GOOD_FOR_MS = 5 * 60_000

const hash = (what: string, value: string) => createHmac("sha256", process.env.BETTER_AUTH_SECRET || "only-for-development").update(`${what}:${value}`).digest("base64url")

export const firstLeg = (): Leg => ({ id: randomUUID(), leg: 0, rounds: 0, taken: 0 })

export function passFor(userId: string, question: string, { id, leg, rounds, taken }: Leg): string {
  const body = Buffer.from(JSON.stringify({ id, user: userId, question: hash("sky-question", question), leg: leg + 1, rounds, taken, until: Date.now() + GOOD_FOR_MS } satisfies z.output<typeof Leg>)).toString("base64url")
  return `${body}.${hash("sky-leg", body)}`
}

/** Checks the pass and uses it up. */
export async function takePass(db: Db, userId: string, { question, went }: Pick<z.output<typeof AskSky>, "question" | "went">): Promise<Leg> {
  const [body = "", signature = ""] = went!.token.split(".")
  const [given, right] = [Buffer.from(signature), Buffer.from(hash("sky-leg", body))]
  const refused = new ApiFailure("bad_request", "Sky can't go on with this. Ask again.")
  if (given.length !== right.length || !timingSafeEqual(given, right)) throw refused
  const leg = Leg.parse(JSON.parse(Buffer.from(body, "base64url").toString()))
  if (leg.user !== userId || leg.question !== hash("sky-question", question) || leg.until < Date.now()) throw refused
  // By when the pass ends, not today: it would be good for once more after midnight.
  if (!(await countOne(db, { key: `sky-leg:${leg.id}:${leg.leg}`, period: new Date(leg.until).toISOString().slice(0, 10), userId }, 1))) throw refused
  return leg
}
