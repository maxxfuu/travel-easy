/** What the (OpenStreetMap) map is showing, so searches can prefer places near it. */
export type MapView = { lat: number; lng: number; zoom: number }

let current: MapView | null = null

export const setMapView = (v: MapView | null) => {
  current = v
}

/** The current view, or null when zoomed out too far for "nearby" to mean anything. */
export const getSearchBias = (): MapView | null => (current && current.zoom >= 6 ? current : null)

/** How much of the map's bottom Sky's box and answer cover, with room for a pin above them. At most a good half. Some when it's closed too. */
export function chatInset(mapHeight: number) {
  // Its content, as the box itself is still growing to that size.
  const content = document.querySelector(".map-chat[data-open] .chat-content")?.getBoundingClientRect()
  return Math.min(content ? window.innerHeight - content.top + 50 : mapHeight * 0.2, mapHeight * 0.6)
}

/** Room above the highest pin for its card, below the search box. Less when the map is short. */
export const cardInset = (mapHeight: number) => Math.max(112, Math.min(300, mapHeight - chatInset(mapHeight) - 160))
