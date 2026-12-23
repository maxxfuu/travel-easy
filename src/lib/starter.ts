import { msg } from "./i18n"

// Someone who picks a place on the landing page finds a small trip there ready once they're logged in, with Sky's chat
// open. The trips themselves are in starter-trips.ts, which only loads for them.

export const STARTERS = {
  taipei: msg("Taipei, Taiwan"),
  shanghai: msg("Shanghai, China"),
  porto: msg("Porto, Portugal"),
  athens: msg("Athens, Greece"),
  zermatt: msg("Zermatt, Switzerland"),
  kyoto: msg("Kyoto, Japan"),
  rio: msg("Rio de Janeiro, Brazil"),
  giza: msg("Giza, Egypt"),
  agra: msg("Agra, India"),
  newyork: msg("New York, USA"),
  banff: msg("Banff, Canada"),
  hanoi: msg("Hanoi, Vietnam"),
} as const
export type Starter = keyof typeof STARTERS

/** Where a card on the landing page goes. Most people who press one are new. */
export const starterLink = (to: Starter) => `/login?to=${to}#signup`
export const readStarter = (to: string | null) => (to && Object.hasOwn(STARTERS, to) ? (to as Starter) : null)

/** Kept in this tab while they log in, which can lead past Google or Apple. */
const KEY = "skyhop:starter"
export const keepStarter = (to: Starter | null) => (to ? sessionStorage.setItem(KEY, to) : sessionStorage.removeItem(KEY))
export const keptStarter = () => readStarter(sessionStorage.getItem(KEY))

/** Whether Sky's chat should open by itself, once. */
let welcome = false
export const isWelcome = () => welcome
export const setWelcome = (next: boolean) => void (welcome = next)
