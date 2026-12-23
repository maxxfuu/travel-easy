import type { Plan } from "@shared/api"
import { msg, type Message } from "./i18n"

export const PLAN_NAMES: Record<Plan, Message> = { free: msg("Free"), plus: msg("Plus"), premium: msg("Premium") }

/** Which part to open the landing page at, from another page. Kept here so that the address stays as it is. */
export const PART_KEY = "skyhop:landing-part"

/** Shows the plans, on the landing page. A trip that isn't saved waits in this tab. */
export function seePlans() {
  sessionStorage.setItem(PART_KEY, "pricing")
  location.href = "/"
}
