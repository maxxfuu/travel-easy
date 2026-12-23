import { useRef, type MouseEvent, type PointerEvent } from "react"

/** How much the card under the mouse grows. Its lift is in the card's styles. */
const GROWTH = 0.1
/** How far from the mouse cards still grow a little, in cards. */
const REACH = 1.6
/** Moving less than this is still a click. */
const SLOP_PX = 6
/** How long the row keeps gliding after it's let go. */
const GLIDE_MS = 325

/** Like the Dock on a Mac: cards grow the nearer the mouse is, and move aside for each other. The rest are dimmed. */
function magnify(row: HTMLElement, x: number) {
  const cards = [...row.querySelectorAll("li")]
  // The list items don't move for this, so it doesn't chase its own changes.
  const boxes = cards.map((card) => card.getBoundingClientRect())
  const away = boxes.map((b) => Math.max(b.left - x, x - b.right, 0))
  const lit = away.indexOf(Math.min(...away))
  const near = boxes.map((b) => {
    const distance = Math.abs(x - (b.left + b.right) / 2) / b.width
    return distance < REACH ? (1 + Math.cos((Math.PI * distance) / REACH)) / 2 : 0
  })
  const extra = boxes.map((b, i) => b.width * GROWTH * near[i])
  // What's under the mouse stays under it, and the others make room on both sides.
  const { left, width } = boxes[lit]
  const across = Math.min(1, Math.max(0, (x - left) / width))
  const sum = (from: number, to: number) => extra.slice(from, to).reduce((a, b) => a + b, 0)
  cards.forEach((card, i) => {
    const middle = i < lit ? -sum(i, lit) + extra[i] / 2 : sum(lit, i) + extra[i] / 2
    card.style.setProperty("--near", near[i].toFixed(3))
    card.style.setProperty("--aside", `${(middle - across * extra[lit]).toFixed(1)}px`)
    card.toggleAttribute("data-lit", i === lit)
    card.toggleAttribute("data-dim", i !== lit)
  })
}

function settle(row: HTMLElement) {
  for (const card of row.querySelectorAll("li")) {
    card.removeAttribute("style")
    card.removeAttribute("data-lit")
    card.removeAttribute("data-dim")
  }
}

/** Moves the row by hand: along its loop, which has no end, or by scrolling when it stands still. */
function slide(row: HTMLElement, by: number, still: boolean) {
  if (still) return void (row.scrollLeft -= by)
  for (const round of row.children as HTMLCollectionOf<HTMLElement>) {
    for (const loop of round.getAnimations()) {
      const length = Number(loop.effect?.getComputedTiming().duration)
      const at = Number(loop.currentTime) - (by / round.offsetWidth) * length
      loop.currentTime = ((at % length) + length) % length
    }
  }
}

/** The row of cards: it magnifies under the mouse, and can be dragged either way with a mouse or finger. */
export function useDock(still: boolean) {
  const drag = useRef({ down: false, moved: false, x: 0, at: 0, speed: 0, frame: 0, mouse: null as number | null })

  const stop = (row: HTMLElement) => {
    cancelAnimationFrame(drag.current.frame)
    drag.current.frame = 0
    row.removeAttribute("data-drag")
  }
  const release = (row: HTMLElement, glides: boolean) => {
    const d = drag.current
    if (!d.down) return
    d.down = false
    // Held still before letting go, it stays where it is.
    if (!glides || !d.moved || still || performance.now() - d.at > 80) return stop(row)
    let last = performance.now()
    const glide = (now: number) => {
      const passed = Math.max(0, now - last)
      last = now
      slide(row, d.speed * passed, still)
      d.speed *= Math.exp(-passed / GLIDE_MS)
      if (d.mouse !== null) magnify(row, d.mouse)
      if (Math.abs(d.speed) < 0.02) return stop(row)
      d.frame = requestAnimationFrame(glide)
    }
    d.frame = requestAnimationFrame(glide)
  }

  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      // Without the loop, a finger scrolls by itself.
      if (e.button !== 0 || !e.isPrimary || (still && e.pointerType !== "mouse")) return
      const d = drag.current
      // Catching it while it glides isn't choosing a card.
      const caught = d.frame !== 0
      stop(e.currentTarget)
      Object.assign(d, { down: true, moved: caught, x: e.clientX, at: performance.now(), speed: 0 })
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const row = e.currentTarget
      const d = drag.current
      const isMouse = e.pointerType === "mouse"
      // Let go outside the window.
      if (d.down && !e.buttons) release(row, false)
      if (d.down) {
        const by = e.clientX - d.x
        if (!row.hasAttribute("data-drag")) {
          if (Math.abs(by) < SLOP_PX) return
          d.moved = true
          row.setAttribute("data-drag", "")
          row.setPointerCapture(e.pointerId)
        }
        const now = performance.now()
        d.speed = d.speed * 0.6 + (by / Math.max(1, now - d.at)) * 0.4
        d.x = e.clientX
        d.at = now
        slide(row, by, still)
      }
      if (!isMouse) return
      const over = row.hasAttribute("data-drag") || (e.target as Element).closest("ul")
      d.mouse = over ? e.clientX : null
      if (over) magnify(row, e.clientX)
      else settle(row)
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => release(e.currentTarget, true),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => release(e.currentTarget, false),
    onPointerLeave(e: PointerEvent<HTMLElement>) {
      drag.current.mouse = null
      settle(e.currentTarget)
    },
    onClickCapture(e: MouseEvent<HTMLElement>) {
      // The keyboard's clicks have no detail, and are never the end of a drag.
      if (!drag.current.moved || e.detail === 0) return
      e.preventDefault()
      e.stopPropagation()
    },
  }
}
