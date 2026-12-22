import { useEffect, useMemo, useState } from "react"
import { findHotels, hotelQuery, rankHotels, type StayFilters } from "@/lib/hotels"
import type { Region } from "@/lib/stay"

/** Moving through areas or filters quickly only searches for the last one. */
const DELAY_MS = 350

type Answer = { query: string; regionId: string; found: Awaited<ReturnType<typeof findHotels>> | null }

const currencyOf = (query: string) => new URLSearchParams(query).get("currency")

/** The area with its hotels and prices. Where there are none to be had, it keeps the stays from the map data. */
export function useHotels(region: Region | null, filters: StayFilters, narrowed: boolean) {
  const [answer, setAnswer] = useState<Answer | null>(null)
  const query = region && hotelQuery(region, filters)
  const regionId = region?.id

  useEffect(() => {
    if (!query || !regionId) return
    const ctrl = new AbortController()
    const timer = setTimeout(() => {
      findHotels(query, ctrl.signal).then(
        (found) => !ctrl.signal.aborted && setAnswer({ query, regionId, found }),
        () => !ctrl.signal.aborted && setAnswer({ query, regionId, found: null }),
      )
    }, DELAY_MS)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
    }
  }, [query, regionId])

  const current = answer?.query === query ? answer : null
  const status = !region ? "idle" : !query ? "dates" : !current ? "loading" : !current.found ? "failed" : current.found.length ? "ready" : narrowed ? "empty" : "unlisted"
  // While a changed filter is searching, the last hotels stay up, unless their prices are in another currency.
  const last = status === "loading" && answer?.found?.length && answer.regionId === regionId && currencyOf(answer.query) === filters.currency ? answer : current
  const found = status === "ready" || status === "empty" || status === "loading" ? last?.found : null
  const shown = useMemo(
    () => (region && found ? { ...region, stays: rankHotels(found, region, filters.sort) } : region),
    [region, found, filters.sort],
  )
  return { region: shown, status }
}
