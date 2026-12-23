import { isHotkey } from "./hotkeys"
import { stillness } from "./look"

const ARROWS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"])

/**
 * Marks the page while someone is stepping through things with the arrow keys or their shortcuts, and choosing with Enter or
 * Space. That is done quickly and often, so it shouldn't wait for animations. Styles read it with
 * `in-data-arrow-keys:`.
 */
const track = (e: Event) => {
  const key = e instanceof KeyboardEvent ? e.key : ""
  if (key === "Enter" || key === " ") return
  document.documentElement.toggleAttribute("data-arrow-keys", ARROWS.has(key) || (e instanceof KeyboardEvent && (isHotkey("next", e) || isHotkey("previous", e))))
}
window.addEventListener("keydown", track, true)
window.addEventListener("pointerdown", track, true)

/** Whether motion started from code should be skipped; styles use `motion-reduce:` and `in-data-arrow-keys:`. */
export const skipMotion = () =>
  document.documentElement.hasAttribute("data-arrow-keys") || stillness()
