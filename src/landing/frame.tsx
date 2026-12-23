import { useState } from "react"
import { MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Toaster } from "@/components/ui/sonner"
import { getLang, msg, setLang, t, useLang } from "@/lib/i18n"
import { askAgain, useMetrics } from "@/lib/metrics"
import { PART_KEY } from "@/lib/plans"
import { cn } from "@/lib/utils"
import { Reveal } from "./parts"
import { SkyEdge } from "./sky"

// What the landing page and the download page share: the bar at the top and the footer.

/** Leads on to the planner at /app. */
export const LOGIN = "/login"
export const ICON = "/app-icon.svg"
const THEME_KEY = "skyhop:landing-theme"
export const LINK = "transition-colors duration-150 hover:text-foreground"
const BRAND = "mr-auto flex items-center gap-2 font-semibold tracking-tight whitespace-nowrap text-foreground"

/** Polished metal: a sheen across the middle and a bright top edge. */
export const GLOSS =
  "rounded-full border-0 bg-transparent hover:bg-transparent bg-(image:--gloss) text-foreground shadow-(--gloss-edge) transition-[filter,scale] hover:brightness-104 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:hover:brightness-125"

/** The parts of the landing page in the menu, in the order they come. */
const PARTS = { features: msg("Features"), destinations: msg("Destinations"), pricing: msg("Pricing"), questions: msg("FAQ") }
type Part = keyof typeof PARTS

/** Scrolls to a part of the page, or to the top. These aren't links, so the address stays as it is. */
function scrollToPart(name?: Part) {
  const part = name && document.querySelector<HTMLElement>(`[data-part=${name}]`)
  if (!part) return scrollTo({ top: 0 })
  part.scrollIntoView()
  // So the keyboard carries on from there.
  part.tabIndex = -1
  part.focus({ preventScroll: true })
}

/** For the landing page, once it's drawn. */
export function openAtPart() {
  const part = sessionStorage.getItem(PART_KEY)
  sessionStorage.removeItem(PART_KEY)
  if (part && part in PARTS) scrollToPart(part as Part)
}

/** `parts` is for the landing page, which the menu goes to parts of. */
export function Nav({ parts = false }: { parts?: boolean }) {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  const toggle = () => {
    setDark(!dark)
    document.documentElement.classList.toggle("dark", !dark)
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", dark ? "#2ba3fb" : "#1b5583")
    localStorage.setItem(THEME_KEY, dark ? "light" : "dark")
  }
  const goTo = (part: Part) => {
    if (parts) return scrollToPart(part)
    sessionStorage.setItem(PART_KEY, part)
    location.href = "/"
  }
  return (
    <>
    {/* A new strip for each theme, as Safari keeps the colour of the old one. */}
    <SkyEdge key={String(dark)} />
    {/* No blur on touch screens: redrawing it for every scrolled frame makes the bar flicker. */}
    <div className="sticky top-0 z-40 mx-auto w-full max-w-5xl will-change-transform px-3 pt-2 sm:px-6">
      <nav aria-label={t("Main")} className="flex items-center gap-5 rounded-full border bg-background/75 py-1.5 pr-1.5 pl-3.5 text-sm text-muted-foreground shadow-sm backdrop-blur-lg pointer-coarse:bg-background/95 pointer-coarse:backdrop-blur-none">
        {parts ? (
          <button type="button" onClick={() => scrollToPart()} className={BRAND}>
            <img src={ICON} alt="" width={20} height={20} /> SkyHop
          </button>
        ) : (
          <a href="/" className={BRAND}>
            <img src={ICON} alt="" width={20} height={20} /> SkyHop
          </a>
        )}
        {(Object.keys(PARTS) as Part[]).map((part) => (
          <button key={part} type="button" onClick={() => goTo(part)} className={cn(LINK, "max-md:hidden")}>
            {t(PARTS[part])}
          </button>
        ))}
        <a href="/download" aria-current={parts ? undefined : "page"} className={cn(LINK, "max-md:hidden")}>
          {t("Download")}
        </a>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={toggle} aria-label={t(dark ? "Use light theme" : "Use dark theme")}>
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
          <Button className={cn(GLOSS, "px-3.5")} nativeButton={false} render={<a href={LOGIN} />}>
            <span>
              {t("Open")}
              <span className="max-[22.5rem]:hidden">
                {getLang() === "zh" ? "" : " "}
                {t("web version")}
              </span>
            </span>
          </Button>
        </div>
      </nav>
    </div>
    </>
  )
}

export const Notices = () => <Toaster theme="light" mobileOffset={{ bottom: 16 }} />

export function Footer() {
  const { on } = useMetrics()
  return (
    <>
    <Separator className="mx-auto max-w-5xl" />
    <footer>
      <Reveal className="mx-auto flex max-w-5xl flex-wrap items-start gap-x-4 gap-y-2 px-4 pt-8 pb-12 leading-[18px] text-xs text-muted-foreground sm:px-6">
      <div className="grid gap-2">
        <span className="flex items-center gap-2 font-semibold text-foreground">
          <img src={ICON} alt="" width={18} height={18} /> SkyHop
        </span>
        <span>
          <MadeWith />
        </span>
      </div>
      <div className="grid gap-3 sm:ml-auto sm:justify-items-end">
        <nav aria-label={t("Legal and contact")} className="flex flex-wrap gap-x-5 gap-y-2">
          <a href="/privacy" className={LINK}>
            {t("Privacy")}
          </a>
          <a href="/terms" className={LINK}>
            {t("Terms")}
          </a>
          {on && (
            <button type="button" className={LINK} onClick={askAgain}>
              {t("Privacy choices")}
            </button>
          )}
          <a href="mailto:founders@skyhop.now" className={LINK}>
            founders@skyhop.now
          </a>
        </nav>
        <LanguageSwitch />
      </div>
      </Reveal>
    </footer>
    </>
  )
}

/** The order of the words differs by language. */
const MadeWith = () =>
  t("Made with {love} by {name}")
    .split(/(\{\w+\})/)
    .map((part, i) =>
      part === "{love}" ? (
        <svg key={i} viewBox="0 0 24 24" role="img" aria-label={t("love")} className="inline size-2.5 fill-[#ea4335] align-[-0.05em]">
          <path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54z" />
        </svg>
      ) : part === "{name}" ? (
        <a key={i} href="https://maxxfuu.com" target="_blank" rel="noreferrer" className={LINK}>
          Max Fu
        </a>
      ) : (
        part
      ),
    )

const LANGUAGES = [
  { id: "en", name: "English" },
  { id: "zh", name: "中文" },
  { id: "es", name: "Español" },
] as const

/** Each in its own words, so people find theirs whatever the page is in. The planner opens in the same one. */
function LanguageSwitch() {
  const lang = useLang()
  return (
    <div role="group" aria-label={t("Language")} className="-ml-2 flex sm:-mr-2 sm:ml-0">
      {LANGUAGES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          lang={id}
          aria-pressed={id === lang}
          onClick={() => setLang(id)}
          className="rounded-md px-2 py-1 outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-pressed:font-semibold aria-pressed:text-foreground pointer-coarse:py-2.5"
        >
          {name}
        </button>
      ))}
    </div>
  )
}
