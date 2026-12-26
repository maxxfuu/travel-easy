/**
 * Where the on-screen keyboard is. iOS lays it over the page without resizing anything, so whatever sits at the
 * bottom ends up under it, and Safari then slides the whole page up to show what's being typed. This keeps the
 * keyboard's height in --keyboard on <html>, so what's written in can ride on it while the rest stays where it is.
 */

const KEY = "skyhop:keyboard"
/** Anything lower is a toolbar coming or going, not a keyboard. */
const LEAST = 120
/** iOS only says how tall it is once it has slid in, so until then we go by last time. */
export const SETTLE_MS = 700
/** What makes room for the keyboard itself, with --keyboard. Safari needn't slide the page for a field in it. */
const RIDES = "[data-rides-keyboard]"
/** A finger that moved further was scrolling, not pressing. */
const PRESS = 10

const NO_KEYS = new Set(["button", "checkbox", "color", "file", "hidden", "image", "radio", "range", "reset", "submit"])

/** `bottom` is where the page ends, `top` and `height` the part of it that shows. */
type View = { bottom: number; top: number; height: number; scale: number }

/** How much of the bottom of the page is covered. Zoomed in, the smaller view isn't a keyboard. */
export function keyboardHeight({ bottom, top, height, scale }: View) {
  if (Math.abs(scale - 1) > 0.01) return 0
  const covered = Math.round(bottom - top - height)
  return covered >= LEAST ? covered : 0
}

/** While it slides, an early measurement can still say the opposite of where it's going. */
export const agrees = (expecting: "up" | "down" | null, height: number) => !expecting || (expecting === "up") === height > 0

/** Before an iPhone's keyboard has ever been measured. A little off is put right once it's up. */
export const guess = (inner: number) => Math.round(inner * 0.46)

const typing = (at: EventTarget | null): at is HTMLElement =>
  at instanceof HTMLTextAreaElement || (at instanceof HTMLInputElement && !NO_KEYS.has(at.type)) || (at instanceof HTMLElement && at.isContentEditable)

/** A phone or tablet, where writing brings up a keyboard on the screen. */
export const onTouch = () => matchMedia("(pointer: coarse)").matches

/** Android's browsers resize the page for the keyboard themselves (app.html asks them to). Apple's don't. */
const lays = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)

type Known = { tall?: number; wide?: number }
const read = (): Known => {
  try {
    const known: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}")
    return known && typeof known === "object" ? known : {}
  } catch {
    return {}
  }
}

export function startKeyboard() {
  const view = window.visualViewport
  if (!view) return
  const known = read()
  const side = () => (window.innerWidth > window.innerHeight ? "wide" : "tall")
  let now = 0
  let timer = 0
  let expecting: "up" | "down" | null = null

  // Marks where the page ends, which is what `bottom: 0` goes by. Browsers disagree on what innerHeight is then.
  const end = document.createElement("div")
  end.style.cssText = "position:fixed;bottom:0;left:0;width:0;height:0;visibility:hidden;pointer-events:none"
  document.body.append(end)

  const riding = () => {
    const at = document.activeElement
    return typing(at) && !!at.closest(RIDES)
  }
  /** The page has nothing to scroll, so any scrolling is Safari making room for the keyboard. */
  const stay = () => {
    const page = document.documentElement
    if (window.scrollY > 0 && riding() && page.scrollHeight <= page.clientHeight + 1) window.scrollTo(0, 0)
  }
  const set = (height: number) => {
    if (height === now) return
    now = height
    document.documentElement.style.setProperty("--keyboard", `${height}px`)
  }
  const measure = () => {
    stay()
    const height = keyboardHeight({ bottom: end.getBoundingClientRect().bottom, top: view.offsetTop, height: view.height, scale: view.scale })
    readout?.(height)
    if (!agrees(expecting, height)) return
    set(height)
    if (!height || view.offsetTop > 0 || known[side()] === height) return
    known[side()] = height
    try {
      localStorage.setItem(KEY, JSON.stringify(known))
    } catch {
      // Private windows may refuse. Then it's measured again next time.
    }
  }
  const expect = (to: "up" | "down", height: number) => {
    expecting = to
    set(height)
    clearTimeout(timer)
    timer = window.setTimeout(() => {
      expecting = null
      measure()
    }, SETTLE_MS)
  }
  /**
   * Safari decides whether to slide the page up at the moment a field is focused, by where the field is then. For
   * that moment it's far up, so the page is left alone. By the next frame it's back, and on its way above the keyboard.
   */
  const away = (field: HTMLElement) => {
    field.style.transform = "translateY(-2000px)"
    requestAnimationFrame(() => (field.style.transform = ""))
  }

  let down = { x: 0, y: 0 }
  document.addEventListener("touchstart", (e) => (down = { x: e.touches[0].clientX, y: e.touches[0].clientY }), { capture: true, passive: true })
  document.addEventListener(
    "touchend",
    (e) => {
      const at = e.target
      const up = e.changedTouches[0]
      if (!typing(at) || at === document.activeElement || !at.closest(RIDES)) return
      if (Math.hypot(up.clientX - down.x, up.clientY - down.y) > PRESS) return
      // Focused here and not by the press that follows, which would be too late to move it away first.
      e.preventDefault()
      away(at)
      at.focus({ preventScroll: true })
    },
    { capture: true, passive: false },
  )
  document.addEventListener("focusin", (e) => {
    if (!typing(e.target) || !onTouch()) return
    if (e.target.closest(RIDES)) away(e.target)
    const height = known[side()] ?? (lays() ? guess(window.innerHeight) : 0)
    if (now) expecting = null
    else if (height) expect("up", height)
  })
  document.addEventListener("focusout", (e) => {
    // Going from one field to the next keeps it up.
    if (now && typing(e.target) && !typing(e.relatedTarget)) expect("down", 0)
  })
  view.addEventListener("resize", measure)
  view.addEventListener("scroll", measure)
  window.addEventListener("scroll", stay, { passive: true })

  // For trying it on a real phone, which has no console: add ?keyboard to the address while developing.
  let readout: ((height: number) => void) | null = null
  if (import.meta.env.DEV && new URLSearchParams(location.search).has("keyboard")) {
    const box = document.createElement("pre")
    box.style.cssText = "position:fixed;top:4rem;left:0.5rem;z-index:9999;margin:0;padding:4px 6px;font:11px/1.3 ui-monospace,monospace;color:#fff;background:#000c;border-radius:6px;pointer-events:none"
    document.body.append(box)
    readout = (height) => {
      box.textContent = `inner ${window.innerHeight} end ${Math.round(end.getBoundingClientRect().bottom)}\nview ${Math.round(view.height)} top ${Math.round(view.offsetTop)} scrollY ${Math.round(window.scrollY)}\nmeasured ${height} set ${now} ${expecting ?? ""}\nknown ${JSON.stringify(known)}`
    }
  }
  measure()
}
