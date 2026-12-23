import type { Plan } from "@shared/api"
import { msg, type Message } from "./i18n"
import { count } from "./metrics"

export const PLAN_NAMES: Record<Plan, Message> = { free: msg("Free"), plus: msg("Plus"), premium: msg("Premium") }

/** Which part to open the landing page at, from another page. Kept here so that the address stays as it is. */
export const PART_KEY = "skyhop:landing-part"

/** Shows the plans, on the landing page. In a new tab, as a trip that isn't saved would go with this one. */
export function seePlans() {
  count("looked at plans")
  // The new tab gets a copy of what's in sessionStorage.
  sessionStorage.setItem(PART_KEY, "pricing")
  open("/", "_blank")
  sessionStorage.removeItem(PART_KEY)
}
