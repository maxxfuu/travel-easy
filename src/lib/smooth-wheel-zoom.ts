import L from "leaflet"

/** The Leaflet internals that its own flyTo animation is built on. */
type LeafletMap = L.Map & {
  _animatingZoom?: boolean
  _onZoomTransitionEnd(): void
  _stop(): void
  _moveStart(zoomChanged: boolean, noMoveStart?: boolean): void
  _move(center: L.LatLng, zoom: number): void
  _moveEnd(zoomChanged: boolean): void
  _limitCenter(center: L.LatLng, zoom: number, bounds?: L.LatLngBoundsExpression): L.LatLng
}

/** Wheel pixels per zoom level: a pinch reports far smaller deltas than a scroll. */
const PINCH_PX = 50
const TRACKPAD_PX = 140
const MOUSE_PX = 200
/** Easing time constants. Trackpads already send smooth input; mouse wheels arrive in coarse notches. */
const TRACKPAD_EASE_MS = 16
const MOUSE_EASE_MS = 60
/** Wait this long after the last scroll before settling, so one gesture stays one movement. */
const SETTLE_MS = 120

/**
 * Continuous scroll-to-zoom around the pointer, replacing Leaflet's handler, which debounces the
 * wheel, jumps in whole zoom levels and stretches a stale image of the map until each jump ends.
 * Returns a cleanup function. Use with `scrollWheelZoom: false` and `zoomSnap: 0`.
 */
export function enableSmoothWheelZoom(leafletMap: L.Map) {
  const map = leafletMap as LeafletMap
  const el = map.getContainer()
  let frame = 0
  let target = 0
  let ease = TRACKPAD_EASE_MS
  let anchor = L.point(0, 0)
  let anchorLatLng = L.latLng(0, 0)
  let lastFrame = 0
  let lastWheel = 0
  let starting = false

  const cancel = () => {
    cancelAnimationFrame(frame)
    frame = 0
  }
  const finish = () => {
    if (!frame) return
    cancel()
    map._moveEnd(true)
  }

  const tick = (now: number) => {
    const zoom = map.getZoom()
    const dt = Math.min(50, Math.max(1, now - lastFrame))
    lastFrame = now
    const gap = target - zoom
    const next = Math.abs(gap) < 0.002 ? target : zoom + gap * (1 - Math.exp(-dt / ease))
    if (next !== zoom) {
      // Keep the spot under the pointer still.
      const offset = anchor.subtract(map.getSize().divideBy(2))
      const center = map.unproject(map.project(anchorLatLng, next).subtract(offset), next)
      map._move(map._limitCenter(center, next, map.options.maxBounds), next)
    } else if (now - lastWheel > SETTLE_MS) {
      finish()
      return
    }
    frame = requestAnimationFrame(tick)
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1
    const delta = e.deltaY * unit
    if (!delta) return
    const isMouse = !e.ctrlKey && (e.deltaMode !== 0 || Math.abs(delta) >= 100)
    ease = isMouse ? MOUSE_EASE_MS : TRACKPAD_EASE_MS
    const px = e.ctrlKey ? PINCH_PX : isMouse ? MOUSE_PX : TRACKPAD_PX

    const pointer = map.mouseEventToContainerPoint(e)
    let moved = !pointer.equals(anchor)
    if (!frame) {
      moved = true
      // Take over from any button zoom or fly-to still in progress.
      if (map._animatingZoom) map._onZoomTransitionEnd()
      map._stop()
      target = map.getZoom()
      starting = true
      map._moveStart(true)
      starting = false
      lastFrame = performance.now()
      frame = requestAnimationFrame(tick)
    }
    lastWheel = performance.now()
    if (moved) {
      // Only when needed: Leaflet rounds this to whole pixels, which would add up to visible drift.
      anchor = pointer
      anchorLatLng = map.containerPointToLatLng(anchor)
    }
    const step = Math.max(-1, Math.min(1, -delta / px))
    target = Math.max(map.getMinZoom(), Math.min(map.getMaxZoom(), target + step))
  }

  // Another movement (fly-to, zoom buttons) has started: let it have the map.
  const onOtherMove = () => {
    if (!starting) cancel()
  }

  el.addEventListener("wheel", onWheel, { passive: false })
  // Settle first, so a drag starts from a finished zoom.
  el.addEventListener("pointerdown", finish, true)
  map.on("zoomstart movestart", onOtherMove)
  return () => {
    cancel()
    el.removeEventListener("wheel", onWheel)
    el.removeEventListener("pointerdown", finish, true)
    map.off("zoomstart movestart", onOtherMove)
  }
}
