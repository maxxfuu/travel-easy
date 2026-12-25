import { and, asc, eq, sql, type AnyColumn } from "drizzle-orm"
import { LIMITS, type Category, type Day, type Place, type TravelLeg, type Trip } from "../../shared/api.js"
import type { Tx } from "../db/client.js"
import { category, day, dayStop, itinerary, place, travelLeg } from "../db/schema.js"
import { ApiFailure } from "../http.js"

/** Leaves out empty columns: optional fields are missing from answers, never null. */
const given = <T extends object>(fields: T) =>
  Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null)) as { [K in keyof T]?: NonNullable<T[K]> }

export const toCategory = ({ id, name, color }: typeof category.$inferSelect): Category => ({ id, name, color })

export const toPlace = (row: typeof place.$inferSelect): Place => {
  const { id, name, address, lat, lng, categoryId, wikidata, googlePlaceId, website, meal, booking, notes, cost } = row
  return { id, name, address, lat, lng, categoryId, ...given({ wikidata, googlePlaceId, website, meal, booking, notes, cost }), createdAt: row.createdAt.getTime() }
}

const toLeg = ({ fromId, toId, minutes, steps, noTransit, others }: typeof travelLeg.$inferSelect): TravelLeg => ({
  fromId,
  toId,
  minutes,
  steps,
  ...given({ noTransit, others }),
})

function byDay<T extends { dayId: string }>(rows: T[]) {
  const groups = new Map<string, T[]>()
  for (const row of rows) {
    const group = groups.get(row.dayId)
    if (group) group.push(row)
    else groups.set(row.dayId, [row])
  }
  return groups
}

/** The itinerary's days in order, or only one of them. */
export async function loadDays(tx: Tx, itineraryId: string, dayId?: string): Promise<Day[]> {
  const only = (column: typeof day.id | typeof dayStop.dayId | typeof travelLeg.dayId) => (dayId === undefined ? undefined : eq(column, dayId))
  const days = await tx.select().from(day).where(and(eq(day.itineraryId, itineraryId), only(day.id))).orderBy(asc(day.position))
  const stops = await tx.select().from(dayStop).where(and(eq(dayStop.itineraryId, itineraryId), only(dayStop.dayId))).orderBy(asc(dayStop.position))
  const legs = await tx.select().from(travelLeg).where(and(eq(travelLeg.itineraryId, itineraryId), only(travelLeg.dayId))).orderBy(asc(travelLeg.position))
  const stopsOf = byDay(stops)
  const legsOf = byDay(legs)
  return days.map(({ id, name, date }) => {
    const dayLegs = legsOf.get(id)
    return { id, name, date: date ?? "", placeIds: (stopsOf.get(id) ?? []).map((s) => s.placeId), ...(dayLegs && { legs: dayLegs.map(toLeg) }) }
  })
}

/** What's in it. How it was left and its budget are in its own row. */
export async function loadTrip(tx: Tx, itineraryId: string): Promise<Omit<Trip, "display" | "budget">> {
  const categories = await tx.select().from(category).where(eq(category.itineraryId, itineraryId)).orderBy(asc(category.position))
  const places = await tx.select().from(place).where(eq(place.itineraryId, itineraryId)).orderBy(asc(place.position))
  return { categories: categories.map(toCategory), places: places.map(toPlace), days: await loadDays(tx, itineraryId) }
}

/** About how many bytes an itinerary is as JSON. */
const jsonBytes = (id: string) => sql`(
  select octet_length(${itinerary.display}::text) + coalesce(octet_length(${itinerary.budget}::text), 0) from ${itinerary} where ${itinerary.id} = ${id}
) + (
  select coalesce(sum(octet_length(to_json(${category.name})::text) + octet_length(${category.id}) + 40), 0) from ${category} where ${category.itineraryId} = ${id}
) + (
  select coalesce(sum(octet_length(json_strip_nulls(json_build_object(
    'id', ${place.id}, 'name', ${place.name}, 'address', ${place.address}, 'lat', ${place.lat}, 'lng', ${place.lng}, 'categoryId', ${place.categoryId},
    'wikidata', ${place.wikidata}, 'googlePlaceId', ${place.googlePlaceId}, 'website', ${place.website}, 'meal', ${place.meal}, 'booking', ${place.booking}, 'notes', ${place.notes},
    'cost', ${place.cost}
  ))::text) + 30), 0) from ${place} where ${place.itineraryId} = ${id}
) + (
  select coalesce(sum(octet_length(to_json(${day.name})::text) + octet_length(${day.id}) + 60), 0) from ${day} where ${day.itineraryId} = ${id}
) + (
  select coalesce(sum(octet_length(${dayStop.placeId}) + 3), 0) from ${dayStop} where ${dayStop.itineraryId} = ${id}
) + (
  select coalesce(sum(octet_length(${travelLeg.steps}::text) + coalesce(octet_length(${travelLeg.others}::text), 0) + octet_length(${travelLeg.fromId}) + octet_length(${travelLeg.toId}) + 80), 0)
  from ${travelLeg} where ${travelLeg.itineraryId} = ${id}
)`

/** The room values take in the database, without reading long ones. */
const stored = (...columns: AnyColumn[]) => sql.join(columns.map((column) => sql`coalesce(pg_column_size(${column}), 0)`), sql` + `)

/** About how many bytes someone's itineraries take in the database. Ids count three times: they're in the indexes too. */
const storedBytes = (userId: string) => sql`(
  select coalesce(sum(${stored(itinerary.display, itinerary.budget)} + 400), 0) from ${itinerary} where ${itinerary.userId} = ${userId}
) + ${sql.join(
  [
    { table: category, ids: [category.itineraryId, category.id], values: [category.name] },
    { table: place, ids: [place.itineraryId, place.id, place.categoryId], values: [place.name, place.address, place.website, place.googlePlaceId, place.wikidata, place.notes, place.cost] },
    { table: day, ids: [day.itineraryId, day.id], values: [day.name] },
    { table: dayStop, ids: [dayStop.itineraryId, dayStop.dayId, dayStop.placeId], values: [] },
    { table: travelLeg, ids: [travelLeg.itineraryId, travelLeg.dayId, travelLeg.fromId, travelLeg.toId], values: [travelLeg.steps, travelLeg.others] },
  ].map(
    ({ table, ids, values }) => sql`(
  select coalesce(sum(3 * (${stored(...ids)}) + ${values.length ? stored(...values) : sql`0`} + 100), 0)
  from ${table} join ${itinerary} on ${itinerary.id} = ${table.itineraryId} where ${itinerary.userId} = ${userId}
)`,
  ),
  sql` + `,
)}`

/** Refuses a change, once it's made, that leaves an itinerary too big to open or someone with more than their share of the database. */
export async function checkRoom(tx: Tx, userId: string, itineraryId: string) {
  const [size] = await tx
    .select({ json: sql`${jsonBytes(itineraryId)}`.mapWith(Number), stored: sql`${storedBytes(userId)}`.mapWith(Number) })
    .from(sql`(select 1) as one`)
  if (size.json > LIMITS.itineraryBytes) throw new ApiFailure("limit_reached", "This itinerary is full. Shorten some notes or delete some places.")
  if (size.stored > LIMITS.accountBytes) throw new ApiFailure("limit_reached", "Your account is full. Delete an itinerary you don't need.")
}

/** Refuses a trip that doesn't fit together, before the database would. */
export function checkTrip({ categories, places, days }: Trip) {
  const idsOf = (items: { id: string }[], what: string) => {
    const ids = new Set(items.map((i) => i.id))
    if (ids.size < items.length) throw new ApiFailure("bad_request", `Two ${what} have the same id.`)
    return ids
  }
  const categoryIds = idsOf(categories, "categories")
  const placeIds = idsOf(places, "places")
  idsOf(days, "days")
  if (places.some((p) => !categoryIds.has(p.categoryId))) throw new ApiFailure("bad_request", "A place is in a category that doesn't exist.")
  const known = (id: string) => placeIds.has(id)
  if (!days.every((d) => d.placeIds.every(known) && (d.legs ?? []).every((l) => known(l.fromId) && known(l.toId))))
    throw new ApiFailure("bad_request", "A day has a place that doesn't exist.")
}

// Postgres allows 65,535 values in one statement; the widest table here has 16 columns.
async function inChunks<T>(rows: T[], insert: (chunk: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 2000) await insert(rows.slice(i, i + 2000))
}

export const placeRow = (itineraryId: string, { createdAt, ...fields }: Place, position: number): typeof place.$inferInsert => ({
  ...fields,
  itineraryId,
  position,
  createdAt: new Date(createdAt),
})

/** Adds stops to days that have none. A place listed twice on a day is kept once. */
export const insertStops = (tx: Tx, itineraryId: string, days: Pick<Day, "id" | "placeIds">[]) =>
  inChunks(
    days.flatMap((d) => [...new Set(d.placeIds)].map((placeId, position) => ({ itineraryId, dayId: d.id, placeId, position }))),
    (rows) => tx.insert(dayStop).values(rows),
  )

/** Adds legs to days that have none. Of two between the same places, the first is the one shown, so it's kept. */
export const insertLegs = (tx: Tx, itineraryId: string, days: Pick<Day, "id" | "legs">[]) =>
  inChunks(
    days.flatMap((d) => (d.legs ?? []).map((leg, position) => ({ ...leg, itineraryId, dayId: d.id, position }))),
    (rows) => tx.insert(travelLeg).values(rows).onConflictDoNothing(),
  )

/** Fills an empty itinerary. The trip must have passed `checkTrip`. */
export async function insertTrip(tx: Tx, itineraryId: string, { categories, places, days }: Omit<Trip, "display" | "budget">) {
  await inChunks(categories.map((c, position) => ({ ...c, itineraryId, position })), (rows) => tx.insert(category).values(rows))
  await inChunks(places.map((p, position) => placeRow(itineraryId, p, position)), (rows) => tx.insert(place).values(rows))
  await inChunks(
    days.map(({ id, name, date }, position) => ({ itineraryId, id, name, date: date || null, position })),
    (rows) => tx.insert(day).values(rows),
  )
  await insertStops(tx, itineraryId, days)
  await insertLegs(tx, itineraryId, days)
}
