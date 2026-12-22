// The app was called Travel Easy until December 2026. What browsers and files kept under that name still works.

const OLD = "travel-easy:"
const NEW = "skyhop:"

/** Itinerary files say what they are. New ones get the first. */
export const FILE_TYPES = ["skyhop-itinerary", "travel-easy-itinerary"]

/** Moves everything this browser saved to its new name. Imported by whatever reads storage first, so it runs before that. */
function rename() {
  const keys = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i))
  for (const key of keys) {
    if (!key?.startsWith(OLD)) continue
    const value = localStorage.getItem(key)
    const name = NEW + key.slice(OLD.length)
    // The old one goes first, so this works even when storage is full: the new one is never bigger.
    localStorage.removeItem(key)
    if (value !== null && localStorage.getItem(name) === null) localStorage.setItem(name, value)
  }
}

try {
  rename()
} catch {
  // Storage is blocked, so nothing was saved either.
}
