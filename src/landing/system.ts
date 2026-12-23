export type Computer = "mac" | "windows" | "linux"

/** The visitor's computer, or null on a phone, a tablet or anything else there won't be a download for. */
function detect(): Computer | null {
  const ua = navigator.userAgent
  // iPads say they're Macs, but Macs have no touch screen.
  if (/iPhone|iPad|iPod|Android/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return null
  return /Mac/.test(ua) ? "mac" : /Windows/.test(ua) ? "windows" : /Linux/.test(ua) ? "linux" : null
}

export const COMPUTER = detect()

/** The newest release's file, so a new version needs no change here: skyhop-now/skyhop-mac's README says how to publish one. */
export const MAC_APP = "https://github.com/skyhop-now/skyhop-mac/releases/latest/download/SkyHop.dmg"

const START_KEY = "skyhop:start-download"

/** For a button on another page: the download page starts the download, so that leaving the page can't stop it. */
export const startOnArrival = () => sessionStorage.setItem(START_KEY, "mac")

/** Whether to start it now. Only once, so reloading doesn't download it again. */
export function shouldStart() {
  const start = sessionStorage.getItem(START_KEY) !== null
  sessionStorage.removeItem(START_KEY)
  return start
}
