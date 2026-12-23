export type Computer = "mac" | "windows" | "linux"

/** The visitor's computer, or null on a phone, a tablet or anything else there won't be a download for. */
function detect(): Computer | null {
  const ua = navigator.userAgent
  // iPads say they're Macs, but Macs have no touch screen.
  if (/iPhone|iPad|iPod|Android/.test(ua) || (/Mac/.test(ua) && navigator.maxTouchPoints > 1)) return null
  return /Mac/.test(ua) ? "mac" : /Windows/.test(ua) ? "windows" : /Linux/.test(ua) ? "linux" : null
}

export const COMPUTER = detect()
