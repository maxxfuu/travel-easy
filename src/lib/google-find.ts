import { distanceKm, isCalled, plain, type Named } from "./geo"
import { placesLibrary } from "./google-photos"
import { searchLanguage } from "./i18n"
import type { Candidate } from "./types"

/** Looks alike in Latin letters: "Jouroku" and "Joroku" are the same name written down differently. */
function isAlike(a: string, b: string) {
  if (!/^[\p{Script=Latin}\p{N}]+$/u.test(a + b)) return false
  const pairs = (s: string) => Array.from({ length: Math.max(s.length - 1, 0) }, (_, i) => s.slice(i, i + 2))
  const [mine, theirs] = [pairs(a), pairs(b)]
  const total = mine.length + theirs.length
  const shared = mine.filter((p) => {
    const i = theirs.indexOf(p)
    if (i >= 0) theirs.splice(i, 1)
    return i >= 0
  }).length
  return total > 0 && (2 * shared) / total >= 0.7
}

/** "麺屋 丈六 難波店" is "麺屋 丈六". Google often leaves out which branch it is. */
const withoutBranch = (name: string) => name.replace(/\s+\S+[店점]$/u, "")

/** Whether Google's name for a place is one of these. */
function isNamed(onMap: string, names: string[]) {
  const found = plain(onMap)
  return names.map(plain).some((wanted) => found && wanted && (isCalled(found, wanted) || isAlike(found, wanted)))
}

/** Its name in English. Some names have more in front in the local language: "二条城", Nijo Castle, is "元離宮二条城". */
async function englishName(id: string) {
  const { Place } = await placesLibrary(AbortSignal.timeout(3000))
  const { place } = await new Place({ id, requestedLanguage: "en" }).fetchFields({ fields: ["displayName"] })
  return place.displayName ?? ""
}

/** The trip keeps the address in the language someone reads. */
export function inMyLanguage(candidate: Candidate): Promise<Candidate> {
  const id = candidate.googlePlaceId!
  let found = translated.get(id)
  if (!found) translated.set(id, (found = translate(candidate)))
  return found
}
const translated = new Map<string, Promise<Candidate>>()

async function translate(candidate: Candidate): Promise<Candidate> {
  try {
    const { Place } = await placesLibrary(AbortSignal.timeout(3000))
    const { place } = await new Place({ id: candidate.googlePlaceId!, requestedLanguage: searchLanguage() }).fetchFields({ fields: ["formattedAddress"] })
    return { ...candidate, address: place.formattedAddress ?? candidate.address }
  } catch {
    return candidate
  }
}

/**
 * The place with this name on Google Maps, or null when Google comes up with another one. Google charges nothing for
 * the search itself, as it only asks for ids, and then for one set of details, or two when the first name differs.
 */
export async function findOnGoogle(
  spot: { name: string; localName: string; address: string },
  area: { name: string; lat: number; lng: number; radiusKm: number; language: string },
  signal: AbortSignal,
): Promise<Named | null> {
  const { Place } = await placesLibrary(signal)
  // Google answers with the name in the language it's asked in, so that's the one to compare.
  const name = spot.localName || spot.name
  const language = spot.localName ? area.language : searchLanguage()
  const dLat = area.radiusKm / 111
  const dLng = dLat / Math.max(Math.cos((area.lat * Math.PI) / 180), 0.1)
  const { places } = await Place.searchByText({
    textQuery: [name, spot.address || area.name].join(" "),
    fields: ["id"],
    language,
    locationRestriction: { north: area.lat + dLat, south: area.lat - dLat, east: area.lng + dLng, west: area.lng - dLng },
    maxResultCount: 1,
  })
  signal.throwIfAborted()
  if (!places[0]) return null
  const { id } = places[0]
  const place = new Place({ id, requestedLanguage: language })
  await place.fetchFields({ fields: ["displayName", "formattedAddress", "location"] })
  signal.throwIfAborted()
  const at = place.location && { lat: place.location.lat(), lng: place.location.lng() }
  if (!at || distanceKm(at, area) > area.radiusKm) return null
  if (!isNamed(place.displayName ?? "", [name, withoutBranch(name), spot.name]) && !(language !== "en" && isNamed(await englishName(id), [spot.name]))) return null
  signal.throwIfAborted()
  const candidate = { name: spot.name, address: place.formattedAddress ?? area.name, ...at, googlePlaceId: id }
  return {
    ...candidate,
    resolve: () => (language === searchLanguage() ? Promise.resolve(candidate) : inMyLanguage(candidate)),
  }
}
