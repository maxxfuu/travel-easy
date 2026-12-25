import { useEffect, useState } from "react"
import { getLang } from "./i18n"
import { loadPlaceInfo } from "./place-info"
import type { FoundSpot } from "./sky"
import type { Candidate } from "./types"

// A pin only shows once its photo is here, and a card once all of it is: nothing fills in while someone looks at it.

/** After this it shows with what there is. A slow photo shouldn't hide a place. */
const PATIENCE_MS = 6000

/** What each card says, in the language it was made ready in. */
const cards = new Map<string, Candidate>()
/** Kept, so the browser doesn't have to load or decode them again. */
const images = new Map<string, HTMLImageElement>()
const keyOf = (spot: FoundSpot) => `${spot.id}#${getLang()}`

const inTime = (work: Promise<unknown>) => {
  let timer: ReturnType<typeof setTimeout>
  const late = new Promise((resolve) => (timer = setTimeout(resolve, PATIENCE_MS)))
  return Promise.race([work.catch(() => {}), late]).finally(() => clearTimeout(timer))
}

async function loadPhoto(place: Candidate) {
  const { image } = await loadPlaceInfo(place, {}, AbortSignal.timeout(PATIENCE_MS))
  if (!image || images.has(image)) return
  const img = new Image()
  img.src = image
  await img.decode()
  images.set(image, img)
}

const placeOf = ({ name }: FoundSpot, { address, lat, lng, wikidata, website, googlePlaceId }: Candidate): Candidate => ({ name, address, lat, lng, wikidata, website, googlePlaceId })
const resolved = (spot: FoundSpot) => spot.resolve().then((found) => placeOf(spot, found), () => placeOf(spot, spot))

async function prepareCard(spot: FoundSpot) {
  const key = keyOf(spot)
  let place = placeOf(spot, spot)
  // It came with everything the card shows. Looking up another photo costs time and money.
  if (spot.hotel?.photo) return void cards.set(key, place)
  await inTime(
    (async () => {
      place = await resolved(spot)
      await loadPhoto(place)
    })(),
  )
  cards.set(key, place)
}

/** For a pin. Google charges for an address in another language, so with Google the rest waits until the card opens. */
export const preparePhoto = (spot: FoundSpot) => (spot.googlePlaceId ? inTime(loadPhoto(placeOf(spot, spot))) : prepareCard(spot))

/** What the card of a spot says, once it's ready. */
export const cardOf = (spot: FoundSpot): Candidate => cards.get(keyOf(spot)) ?? placeOf(spot, spot)

/** Gets the card ready when it's wanted, and tells when it is. */
export function useCardReady(spot: FoundSpot, wanted: boolean) {
  const key = keyOf(spot)
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!wanted || cards.has(key)) return
    let gone = false
    void prepareCard(spot).then(() => !gone && redraw((n) => n + 1))
    return () => {
      gone = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, wanted])
  return cards.has(key)
}
