import { useEffect, useRef, useState } from "react"
import { basisOf, suggestRegions, type Region } from "@/lib/sojourn"
import type { TravelStore } from "@/lib/store"

/** Suggested areas to stay, kept while the app is open so switching tabs doesn't look them up again. */
export function useSojourn({ places, days, categories }: TravelStore) {
  const [regions, setRegions] = useState<Region[] | null>(null)
  const [regionId, setRegionId] = useState<string | null>(null)
  const [stayId, setStayId] = useState<string | null>(null)
  const [progress, setProgress] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** The places and days the suggestions were made from. */
  const [basis, setBasis] = useState("")
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])

  const suggest = async () => {
    running.current?.abort()
    const ctrl = new AbortController()
    running.current = ctrl
    setError(null)
    setStayId(null)
    setProgress("Looking at your places…")
    try {
      await suggestRegions(places, days, categories, ctrl.signal, setProgress, (found) => {
        setRegions(found)
        setBasis(basisOf(places, days))
        // Show the first area straight away, and keep whichever one is being looked at after that.
        setRegionId((id) => (found.some((r) => r.id === id) ? id : (found[0]?.id ?? null)))
      })
    } catch {
      if (ctrl.signal.aborted) return
      setError("Couldn't reach the map data. Try again in a minute.")
    }
    setProgress(null)
  }

  return {
    regions,
    region: regions?.find((r) => r.id === regionId) ?? null,
    stayId,
    progress,
    error,
    stale: regions !== null && basis !== basisOf(places, days),
    suggest,
    selectRegion: (id: string) => {
      setRegionId(id)
      setStayId(null)
    },
    selectStay: setStayId,
  }
}

export type Sojourn = ReturnType<typeof useSojourn>
