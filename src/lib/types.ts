export type Category = {
  id: string
  name: string
  color: string
}

export type Meal = "breakfast" | "lunch" | "dinner" | "night" | "unsure"

/** For everyone together, for the whole visit or stay. */
export type Cost = {
  amount: number
  /** Like "JPY". */
  currency: string
  /** Not looked up, only about what it costs. */
  estimate: boolean
}

export type Place = {
  id: string
  name: string
  address: string
  lat: number
  lng: number
  /** Wikidata item from OpenStreetMap (e.g. "Q287165"), used to find a photo and description. */
  wikidata?: string
  /** Google place ID, when the place came from Google search. */
  googlePlaceId?: string
  /** Its own website, used to find a photo. */
  website?: string
  categoryId: string
  /** Which meal it's for, or "night" for after dinner; only shown while the place is in a food category. */
  meal?: Meal
  /** Has to be booked ahead, or is. */
  booking?: "needed" | "done"
  notes?: string
  cost?: Cost
  createdAt: number
}

/** A search result that hasn't been saved yet. */
export type Candidate = {
  name: string
  address: string
  lat: number
  lng: number
  wikidata?: string
  googlePlaceId?: string
  /** Its own website, used to find a photo. */
  website?: string
  booking?: Place["booking"]
}

export const CATEGORY_COLORS = [
  "#3b82f6", // blue
  "#f59e0b", // amber
  "#10b981", // emerald
  "#ef4444", // red
  "#a855f7", // purple
  "#ec4899", // pink
  "#14b8a6", // teal
  "#f97316", // orange
] as const

/** One day of the itinerary: an ordered list of saved places (a place can appear on several days). */
export type Day = {
  id: string
  name: string
  /** ISO date (yyyy-mm-dd), optional. */
  date: string
  placeIds: string[]
  /** Saved travel notes, matched to consecutive stops by id so reordering simply hides stale ones. */
  legs?: TravelLeg[]
}

export type TravelStep = {
  mode: "walk" | "bike" | "train" | "subway" | "tram" | "bus" | "ferry" | "flight"
  minutes: number
  /** Line or operator, e.g. "JR Yamanote Line". Absent for walks. */
  line?: string
  from?: string
  to?: string
  toward?: string
}

/** How to get from one stop to another. */
export type TravelLeg = {
  fromId: string
  toId: string
  minutes: number
  steps: TravelStep[]
  /** Too far for a short walk, but no public transport was found. */
  noTransit?: boolean
  /** Slower ways to make the same trip. */
  others?: { mode: "walk" | "bike" | "transit"; minutes: number }[]
}
