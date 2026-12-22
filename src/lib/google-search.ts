import { useCallback, useRef } from "react"
import { useMap, useMapsLibrary } from "@vis.gl/react-google-maps"
import type { Candidate } from "./types"
import { msg, searchLanguage } from "./i18n"

/** A search result that is resolved to exact coordinates only when picked. */
export type Suggestion = {
  id: string
  name: string
  address: string
  resolve: () => Promise<Candidate>
}

/**
 * Google Places autocomplete. One session token covers the keystrokes of a search plus the
 * single details lookup for the picked place, which is how Google bills it as one session.
 */
export function useGooglePlacesSearch() {
  const places = useMapsLibrary("places")
  const map = useMap()
  const tokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null)

  const suggest = useCallback(
    async (input: string): Promise<Suggestion[]> => {
      if (!places || !input.trim()) return []
      tokenRef.current ??= new places.AutocompleteSessionToken()
      const request: google.maps.places.AutocompleteRequest = {
        input,
        sessionToken: tokenRef.current,
        language: searchLanguage(),
      }
      // Prefer results around what's on screen (e.g. "Rokuen" while looking at Nara).
      const bounds = map?.getBounds()
      if (bounds && (map?.getZoom() ?? 0) >= 6) request.locationBias = bounds

      const { suggestions } = await places.AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
      return suggestions.flatMap((s) => {
        const p = s.placePrediction
        if (!p) return []
        return [
          {
            id: p.placeId,
            name: p.mainText?.text ?? p.text.text,
            address: p.secondaryText?.text ?? p.text.text,
            resolve: async () => {
              const { place } = await p.toPlace().fetchFields({ fields: ["displayName", "formattedAddress", "location"] })
              tokenRef.current = null // the session ends with this lookup
              const loc = place.location
              if (!loc) throw new Error(msg("Google didn't return a location for this place"))
              return {
                name: place.displayName ?? p.mainText?.text ?? p.text.text,
                address: place.formattedAddress ?? p.text.text,
                lat: loc.lat(),
                lng: loc.lng(),
                googlePlaceId: place.id,
              }
            },
          },
        ]
      })
    },
    [places, map],
  )

  return { ready: !!places, suggest }
}
