import type { FullItinerary } from "@shared/api"
import { getTrip, onRemoving } from "./library"
import { stillness } from "./look"

/** A place that's removed goes up in a puff of smoke, wherever it was on screen: in the lists and on the map. */

// What can go has `data-poof`: the list it's in, or "pin", and then the place's id.

const LAST_MS = 420
const FADE_MS = 160
/** Deleting everything shouldn't draw hundreds of them. */
const AT_ONCE = 24

type Spot = { x: number; y: number; width: number; height: number }

const onDays = ({ days }: Pick<FullItinerary, "days">) => {
  const all = new Map<string, Set<string>>()
  for (const { id, placeIds } of days) for (const placeId of placeIds) all.set(placeId, (all.get(placeId) ?? new Set()).add(id))
  return all
}

/** The places that are gone, or off a day without going to another. */
export function removedBetween<P extends { id: string }>(before: { places: P[] } & Pick<FullItinerary, "days">, now: Pick<FullItinerary, "days" | "places">): P[] {
  const left = new Set(now.places.map((p) => p.id))
  const [was, is] = [onDays(before), onDays(now)]
  return before.places.filter(({ id }) => {
    if (!left.has(id)) return true
    const [from, to] = [was.get(id) ?? new Set(), is.get(id) ?? new Set()]
    return [...from].some((day) => !to.has(day)) && [...to].every((day) => from.has(day))
  })
}

/** Not what's scrolled out of its list, or a pin behind the chat. */
function isSeen(el: HTMLElement, { x, y, width, height }: Spot) {
  const stack = document.elementsFromPoint(x + width / 2, y + height / 2)
  return stack.some((at) => el.contains(at)) && !(el.dataset.poof!.startsWith("pin:") && stack.some((at) => at.closest(".map-chat[data-open]")))
}

function following(el: Element) {
  const all: Element[] = []
  for (let at = el.nextElementSibling; at; at = at.nextElementSibling) all.push(at)
  return all
}

let isWatching = false

/** Called right before something may be removed, while it's all still on screen. */
function watch() {
  if (isWatching || document.hidden) return
  isWatching = true
  const before = getTrip()
  const seen = [...document.querySelectorAll<HTMLElement>("[data-poof]")].flatMap((el) => {
    const at = el.getBoundingClientRect()
    return at.width > 0 && isSeen(el, at) ? [{ el, at, list: el.parentElement, below: following(el) }] : []
  })
  // By then all changes made at once are on screen, so a place that moved is where it went.
  requestAnimationFrame(() => {
    isWatching = false
    const now = getTrip()
    if (now.id !== before.id) return
    const removed = new Set(removedBetween(before, now).map((p) => p.id))
    const gone = seen.filter(({ el }) => {
      const name = el.dataset.poof!
      return !el.isConnected && removed.has(name.slice(name.lastIndexOf(":") + 1)) && !document.querySelector(`[data-poof="${CSS.escape(name)}"]`)
    })
    for (const { el, at, list, below } of gone.slice(0, AT_ONCE)) {
      if (el.tagName === "LI" && list?.isConnected) closeGap(list, below.find((row) => row.parentElement === list) ?? null, at.height)
      poof(el, at)
    }
  })
}

export const startPoofs = () => onRemoving(watch)

/** Keeps the room of a row for a moment, so the ones below don't jump into the smoke. */
function closeGap(list: Element, next: Element | null, height: number) {
  if (stillness()) return
  const gap = document.createElement("li")
  gap.ariaHidden = "true"
  list.insertBefore(gap, next)
  const closing = gap.animate([{ height: `${height}px` }, { height: `${height}px`, offset: 0.35 }, { height: "0px" }], { duration: LAST_MS, easing: "ease-in-out" })
  closing.onfinish = closing.oncancel = () => gap.remove()
}

/** Shows a copy of it that swells a little and dissolves, with smoke around it. Gives back when that's over. */
export async function poof(el: HTMLElement, { x, y, width, height }: Spot): Promise<void> {
  const layer = document.createElement("div")
  layer.className = "poof"
  layer.ariaHidden = "true"
  layer.inert = true
  Object.assign(layer.style, { left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px` })
  const copy = el.cloneNode(true) as HTMLElement
  // Nothing should take the copy for the real one.
  for (const part of [copy, ...copy.querySelectorAll("[id]")]) for (const name of ["id", "data-poof", "data-place-id"]) part.removeAttribute(name)
  layer.append(copy)
  document.body.append(layer)
  const still = stillness()
  const all = [
    copy.animate(
      still
        ? [{ opacity: 1 }, { opacity: 0 }]
        : [
            { opacity: 1, transform: "none", filter: "blur(0)" },
            { opacity: 0.9, transform: "scale(1.06)", filter: "blur(1px)", offset: 0.25 },
            { opacity: 0, transform: "scale(0.7)", filter: "blur(8px)" },
          ],
      { duration: still ? FADE_MS : LAST_MS * 0.7, easing: "ease-out", fill: "forwards" },
    ),
  ]
  if (!still) {
    const puffs = Math.min(8 + Math.round(width / 30), 16)
    for (let i = 0; i < puffs; i++) {
      const puff = document.createElement("i")
      const size = Math.min(Math.max(height * 0.9, 24), 44) * (0.7 + Math.random() * 0.6)
      const angle = (i / puffs) * 2 * Math.PI + Math.random() * 0.5
      const [dx, dy] = [Math.cos(angle), Math.sin(angle)]
      const away = 12 + Math.random() * 14
      Object.assign(puff.style, { width: `${size}px`, height: `${size}px`, left: `${width / 2 + (dx * width) / 2.4 - size / 2}px`, top: `${height / 2 + (dy * height) / 2.4 - size / 2}px` })
      layer.append(puff)
      all.push(
        puff.animate(
          [
            { opacity: 0, transform: "scale(0.3)" },
            { opacity: 0.9, transform: `translate(${dx * away * 0.5}px, ${dy * away * 0.5}px) scale(1)`, offset: 0.3 },
            { opacity: 0, transform: `translate(${dx * away}px, ${dy * away - 8}px) scale(1.5)` },
          ],
          { duration: LAST_MS, delay: 40 + Math.random() * 40, easing: "ease-out", fill: "both" },
        ),
      )
    }
  }
  await Promise.allSettled(all.map((a) => a.finished))
  layer.remove()
}
