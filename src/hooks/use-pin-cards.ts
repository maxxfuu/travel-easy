import { useEffect, useRef, useState } from "react"

/** Passing over a pin on the way to another shouldn't open it: each card can cost a photo lookup. */
const OPEN_MS = 120
/** Long enough to move from the pin into its card. */
const CLOSE_MS = 250

const canHover = () => matchMedia("(hover: hover)").matches
/** Also the card's own edge, which belongs to the map. */
const overCard = () => [...document.querySelectorAll("[data-spot-card]")].some((card) => (card.closest(".gm-style-iw-c, .leaflet-popup") ?? card).matches(":hover"))

/**
 * Which of Sky's pins shows its card. A click opens it and moves the map there, and another click closes it. Hovering
 * shows it for as long as the mouse is on the pin or the card, or until it's closed once someone starts using it.
 */
export function usePinCards({ ids, openId, onOpen, onClose }: { ids: string[]; openId: string | null; onOpen: (id: string) => void; onClose: () => void }) {
  const [hovered, setHovered] = useState<string | null>(null)
  // It may just have been added to the trip.
  const hoverId = hovered !== null && ids.includes(hovered) ? hovered : null
  const shownId = hoverId ?? openId
  const timer = useRef(0)
  /** The card someone clicked or typed in. */
  const used = useRef<string | null>(null)
  /** Just closed with a click, so the mouse is still on it. */
  const closed = useRef<string | null>(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const inUse = () => shownId !== null && used.current === shownId
  const reset = () => {
    clearTimeout(timer.current)
    used.current = null
    setHovered(null)
  }
  const closeUnlessOver = () => {
    timer.current = window.setTimeout(() => {
      if (used.current !== null) return
      if (overCard()) closeUnlessOver()
      else setHovered(null)
    }, CLOSE_MS)
  }
  return {
    shownId,
    /** Whatever was hovered goes too. */
    reset,
    use: (id: string) => void (used.current = id),
    enter: (id: string) => {
      if (!canHover() || closed.current === id || inUse()) return
      clearTimeout(timer.current)
      used.current = null
      timer.current = window.setTimeout(() => setHovered(id), OPEN_MS)
    },
    leave: () => {
      closed.current = null
      if (inUse()) return
      clearTimeout(timer.current)
      closeUnlessOver()
    },
    click: (id: string) => {
      const close = id === openId || (id === shownId && inUse())
      reset()
      closed.current = close ? id : null
      if (close) onClose()
      else onOpen(id)
    },
  }
}
