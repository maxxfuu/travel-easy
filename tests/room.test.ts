/** How much one itinerary and one account can hold. */
import { beforeAll, expect, test } from "vitest"
import { LIMITS, type Trip } from "../shared/api.js"
import { aDay, aPlace, fullTrip, gone, list, makeApp, newItinerary, ok, read, refused, signUp, uid, type TestApp } from "./helpers.js"

let t: TestApp
beforeAll(async () => {
  t = await makeApp()
})

/** Doesn't compress much, like a real attempt to fill the database. */
const noise = (length: number) => {
  let text = ""
  while (text.length < length) text += uid()
  return text.slice(0, length)
}
const withNotes = (count: number, notes: () => string): Trip => ({ ...fullTrip(), days: [], places: Array.from({ length: count }, () => aPlace({ notes: notes() })) })

test("an itinerary never gets too big to open", async () => {
  const who = await signUp(t)
  // A new line takes two bytes in JSON, and this one three.
  const { id } = await newItinerary(who, withNotes(100, () => "\n".repeat(20_000)))
  const url = `/itineraries/${id}`
  const notes = "京".repeat(20_000)
  let last = ""
  let status = 201
  for (let i = 0; i < 10 && status === 201; i++) {
    const place = aPlace({ notes })
    status = (await who.post(`${url}/places`, { place })).status
    if (status === 201) last = place.id
  }
  expect(status).toBe(422)
  const longer = (await read(who, id)).places.slice(0, 5)
  const answers = await Promise.all(longer.map((p) => who.patch(`${url}/places/${p.id}`, { notes })))
  expect(answers.map((r) => r.status)).toContain(422)

  const size = (await (await who.get(url)).arrayBuffer()).byteLength
  expect(size).toBeGreaterThan(LIMITS.itineraryBytes * 0.9)
  expect(size).toBeLessThan(4_400_000)
  // Making room works.
  for (const p of [longer[0].id, longer[1].id, last]) await gone(who.del(`${url}/places/${p}`))
  await ok(who.post(`${url}/places`, { place: aPlace({ notes }) }), 201)
})

test("an account can't fill the database", async () => {
  const who = await signUp(t)
  const trip = withNotes(180, () => noise(20_000))
  let status = 201
  let made = 0
  for (; status === 201 && made < 20; made++) status = (await who.post("/itineraries", { id: uid(), name: "Big", trip })).status
  expect(status).toBe(422)
  const { itineraries } = await list(who)
  expect(itineraries).toHaveLength(made - 1)
  expect(itineraries.length).toBeLessThan(7)
  // Everyone else goes on as usual, and so does this one after deleting something.
  await newItinerary(await signUp(t), fullTrip())
  await ok(who.del(`/itineraries/${itineraries[0].id}`))
  await newItinerary(who, fullTrip())
})

test("many days full of stops count too", async () => {
  const who = await signUp(t)
  const places = Array.from({ length: LIMITS.stops }, () => aPlace())
  const placeIds = places.map((p) => p.id)
  const days = Array.from({ length: 300 }, () => ({ ...aDay(), placeIds }))
  await refused(who.post("/itineraries", { id: uid(), name: "Stops", trip: { ...fullTrip(), places, days } }), 422)
  await newItinerary(who, { ...fullTrip(), places, days: days.slice(0, 60) })
})
