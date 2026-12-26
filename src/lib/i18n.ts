import { useSyncExternalStore } from "react"
import { es } from "./es"
import { zh } from "./zh"

/** The app's text is written in English where it's used, and looked up in `zh` or `es` when the language is Traditional Chinese or Spanish. */
export type Lang = "en" | "zh" | "es"
/** Text with a translation: using any other fails the build. */
export type Message = keyof typeof zh

const TRANSLATIONS: Record<Exclude<Lang, "en">, Record<Message, string>> = { zh, es }
/** Names saved while the Chinese was Simplified. They're still the app's own, so they follow the language too. */
const SIMPLIFIED: Partial<Record<Message, string>> = {
  "Places to Eat": "餐饮",
  Restaurants: "餐厅",
  Cafes: "咖啡馆",
  Hotels: "酒店",
  Shopping: "购物",
  Attractions: "景点",
  Sights: "观光",
  Sightseeing: "观光游览",
  Museums: "博物馆",
  Parks: "公园",
  Temples: "寺庙",
  Beaches: "海滩",
  Activities: "活动",
  "Things to Do": "游玩",
}
/** Whether it's how any of the languages writes this. */
const isAny = (name: string, message: Message) => name === message || name === SIMPLIFIED[message] || Object.values(TRANSLATIONS).some((t) => t[message] === name)
/** The browser's own language, down to the country, when it's this one. */
const browser = (l: Lang) => (navigator.language.toLowerCase().split("-")[0] === l ? navigator.language : undefined)

const KEY = "skyhop:language"

function saved(): Lang {
  const value = localStorage.getItem(KEY)
  if (value === "en" || value === "zh" || value === "es") return value
  return browser("zh") ? "zh" : browser("es") ? "es" : "en"
}

let lang = saved()
const listeners = new Set<() => void>()

function apply(next: Lang) {
  lang = next
  // Also picks the Chinese shapes of characters that Japanese draws differently.
  document.documentElement.lang = next === "zh" ? "zh-TW" : next
  listeners.forEach((changed) => changed())
}
apply(lang)
// Other tabs follow.
addEventListener("storage", (e) => e.key === KEY && apply(saved()))

export const getLang = () => lang
export function setLang(next: Lang) {
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // Full: it lasts until the page is closed.
  }
  apply(next)
}

/** Redraws the component, and everything in it, when the language changes. */
export const useLang = () =>
  useSyncExternalStore((changed) => {
    listeners.add(changed)
    return () => void listeners.delete(changed)
  }, getLang)

type Values = Record<string, string | number>

/** Text in the current language, with each `{name}` filled in. */
export function t(message: Message, values: Values = {}): string {
  const text = lang === "en" ? message : TRANSLATIONS[lang][message]
  return text.replace(/\{(\w+)\}/g, (all, name: string) => String(values[name] ?? all))
}

/** For text that may not have a translation, like an error from elsewhere: it's shown as it is. */
export const tr = (text: string) => (Object.hasOwn(zh, text) ? t(text as Message) : text)

/** Marks text that's kept for later and translated when it's shown. */
export const msg = (message: Message) => message

const COUNTED = {
  place: ["{n} place", "{n} places"],
  day: ["{n} day", "{n} days"],
  stop: ["{n} stop", "{n} stops"],
  area: ["{n} area", "{n} areas"],
  stay: ["{n} stay", "{n} stays"],
  invitation: ["{n} invitation", "{n} invitations"],
  destination: ["{n} destination", "{n} destinations"],
  restaurant: ["{n} restaurant", "{n} restaurants"],
} as const satisfies Record<string, readonly [Message, Message]>

/** "1 place", "2 places" */
export const count = (n: number, what: keyof typeof COUNTED) => t(COUNTED[what][n === 1 ? 0 : 1], { n })

/** A name the app gave follows the language; one that someone typed never changes. */
export const defaultName = (name: string, given: Message) => (isAny(name, given) ? t(given) : name)

const CATEGORIES = [
  "Destinations", "Accommodations", "Restaurants", "Places to Stay", "Places to Eat", "Food", "Cafes", "Bars", "Hotels", "Shopping", "Shops", "Attractions",
  "Sights", "Sightseeing", "Museums", "Parks", "Temples", "Beaches", "Activities", "Things to Do", "Nightlife", "Transport", "Other",
] as const satisfies Message[]

/** The built-in category names, and common ones people type, follow the language. Any other stays as it is. */
export function categoryName(name: string) {
  const typed = name.trim().toLowerCase()
  const known = CATEGORIES.find((c) => isAny(name, c) || (lang !== "en" && typed === c.toLowerCase()))
  return known ? t(known) : name
}

/** The same for "Day 3". */
export function dayName(name: string) {
  const n = /^(?:(?:Day|Día) (\d+)|第 ?(\d+) ?天)$/.exec(name)
  return n ? t("Day {n}", { n: n[1] ?? n[2] }) : name
}

/** For prices and numbers. */
export const locale = () => (lang === "zh" ? "zh-TW" : lang === "es" ? (browser("es") ?? "es-ES") : "en-US")
/** For dates, which keep the browser's own order in English. */
export const dateLocale = () => (lang === "en" ? (browser("en") ?? "en-US") : locale())
/** What to ask map services for. English keeps to the browser's language, so place names stay as they were. */
export const searchLanguage = () => (lang === "zh" ? "zh-TW" : lang === "es" ? "es" : browser("zh") || browser("es") ? "en" : navigator.language || "en")
