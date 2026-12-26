import { and, asc, eq, inArray, isNotNull, or, sql } from "drizzle-orm"
import type { Member, Person } from "../shared/api.js"
import type { Db, Tx } from "./db/client.js"
import { itinerary, member, presence, user } from "./db/schema.js"

/** Only the itineraries someone may open: their own, and those they joined. Being invited isn't enough. */
export const theirs = (tx: Tx | Db, userId: string) =>
  or(
    eq(itinerary.userId, userId),
    inArray(itinerary.id, tx.select({ id: member.itineraryId }).from(member).where(and(eq(member.userId, userId), isNotNull(member.joinedAt)))),
  )

/** What others see of someone. An uploaded picture gets the address that works for them: /api/me/avatar shows everyone their own. */
export const toPerson = ({ name, image }: Person): Person => ({ name, image: image?.replace(/^\/api\/me\/avatar\?v=/, "/api/avatars/") ?? null })

/** The app says that it's open every 15 seconds. One that's late or lost doesn't matter. */
const ACTIVE = sql.raw("interval '35 seconds'")

/** Everyone in an itinerary, the host first, and for the host also who is invited. */
export async function peopleIn(tx: Tx, itineraryId: string, hostId: string, viewerId: string): Promise<Member[]> {
  const rows = await tx
    .select({ id: user.id, name: user.name, image: user.image, joinedAt: member.joinedAt, isActive: sql<boolean>`coalesce(${presence.seenAt} > now() - ${ACTIVE}, false)` })
    .from(user)
    .leftJoin(member, and(eq(member.userId, user.id), eq(member.itineraryId, itineraryId)))
    .leftJoin(presence, and(eq(presence.userId, user.id), eq(presence.itineraryId, itineraryId)))
    .where(or(eq(user.id, hostId), viewerId === hostId ? isNotNull(member.userId) : isNotNull(member.joinedAt)))
    .orderBy(sql`${user.id} <> ${hostId}`, asc(member.joinedAt), asc(user.id))
  return rows.map(({ id, isActive, joinedAt, ...person }) => ({
    ...toPerson(person),
    isActive,
    ...(id !== hostId && !joinedAt && { isInvited: true as const }),
  }))
}
