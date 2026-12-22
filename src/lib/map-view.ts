/** What the (OpenStreetMap) map is showing, so searches can prefer places near it. */
export type MapView = { lat: number; lng: number; zoom: number }

let current: MapView | null = null

export const setMapView = (v: MapView | null) => {
  current = v
}

/** The current view, or null when zoomed out too far for "nearby" to mean anything. */
export const getSearchBias = (): MapView | null => (current && current.zoom >= 6 ? current : null)
