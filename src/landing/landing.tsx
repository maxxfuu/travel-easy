import { useEffect, useState } from "react"
import { GlobeIcon, MoonIcon, SunIcon } from "lucide-react"
import { toast } from "sonner"
import { AppleLogo } from "@/components/logos"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { Toaster } from "@/components/ui/sonner"
import { getLang, msg, setLang, t, tr, useLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { FindCard, LanguageCard, RouteCard, SortCard, StayCard, WaysCard } from "./cards"
import { Demo } from "./demo"
import { Flight } from "./flight/flight"
import { Reveal } from "./parts"
import { Sky, SkyEdge } from "./sky"

/** Leads on to the planner at /app. */
const LOGIN = "/login"
const ICON = "/app-icon.svg"
const REPO = "https://github.com/maxxfuu/skyhop"
const THEME_KEY = "skyhop:landing-theme"

/** For fingers, shown instead of CONTROLS on touch screens. */
const TOUCH_CONTROLS: [string[], string][] = [
  [[msg("Pinch")], msg("Zoom the map")],
  [[msg("Swipe")], msg("Browse a day's stops")],
  [[msg("Tap")], msg("Fold a day or category")],
  [["•••"], msg("Move, plan or add notes")],
]

const CONTROLS: [string[], string][] = [
  [["⌘", "B"], msg("Toggle sidebar")],
  [["←", "→"], msg("Previous / next stop")],
  [[msg("Scroll")], msg("Zoom the map")],
  [[msg("Drag")], msg("Move to a category")],
  [[msg("Click")], msg("Fold a day or category")],
  [[msg("Drag edge")], msg("Resize sidebar")],
]

/** Polished metal: a sheen across the middle and a bright top edge. */
const GLOSS =
  "rounded-full border-0 bg-transparent hover:bg-transparent bg-(image:--gloss) text-foreground shadow-(--gloss-edge) transition-[filter,scale] hover:brightness-104 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:hover:brightness-125"

const LINK = "transition-colors duration-150 hover:text-foreground"
const SECTION = "mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20"

export function Landing() {
  const lang = useLang()
  useEffect(() => {
    document.title = `SkyHop – ${t("Plan your whole trip on one map")}`
  }, [lang])
  useEffect(() => {
    // A link to a section, from before the menu left the address alone.
    if (!location.hash) return
    const section = document.getElementById(location.hash.slice(1))
    history.replaceState(history.state, "", location.pathname + location.search)
    section?.scrollIntoView({ behavior: "instant" })
  }, [])
  return (
    <div className="relative isolate min-h-dvh overflow-x-clip bg-background">
      <Sky />
      <Nav />
      <Flight>
      <main>
        <header className="flex flex-col items-center px-4 pt-16 pb-14 text-center sm:pt-20 sm:pb-16 transition-[opacity,translate] duration-500 ease-out starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0">
          <img className="rounded-2xl shadow-lg shadow-primary/30" src={ICON} alt="" width={68} height={68} />
          <h1 className="mt-7 text-4xl font-bold tracking-tighter sm:text-5xl">SkyHop.</h1>
          <p className="mt-2.5 text-xl font-semibold tracking-tight text-muted-foreground sm:text-2xl">{t("Your whole trip on one map.")}</p>
          <p className="mt-4 text-sm text-muted-foreground">{t("Save places, sort them into days, get the best route.")}</p>
          <Actions />
        </header>
        <Reveal>
          <Demo />
        </Reveal>

        <Separator className="mx-auto max-w-5xl" />
        <section id="features" className={cn(SECTION, "outline-none")}>
          <Reveal>
            <h2 className="text-lg font-semibold tracking-tight">{t("Plan it in minutes")}</h2>
          </Reveal>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:gap-8">
            {[RouteCard, SortCard, WaysCard, FindCard, StayCard, LanguageCard].map((Feature, i) => (
              <Reveal key={i} delay={(i % 2) * 0.08} className="h-full">
                <Feature />
              </Reveal>
            ))}
          </div>
        </section>

        <Separator className="mx-auto max-w-5xl" />
        <section id="controls" className={cn(SECTION, "outline-none grid gap-8 sm:grid-cols-[12rem_1fr]")}>
          <Reveal>
            <h2 className="text-lg font-semibold tracking-tight">{t("Controls")}</h2>
          </Reveal>
          <Controls items={CONTROLS} className="pointer-coarse:hidden" />
          <Controls items={TOUCH_CONTROLS} className="hidden pointer-coarse:grid" />
        </section>
      </main>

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
            <a href="mailto:me@maxxfuu.com" className={LINK}>
              me@maxxfuu.com
            </a>
          </nav>
          <LanguageSwitch />
        </div>
        </Reveal>
      </footer>
      </Flight>
      <Toaster theme="light" mobileOffset={{ bottom: 16 }} />
    </div>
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

function Controls({ items, className }: { items: [string[], string][]; className: string }) {
  return (
    <dl className={cn("grid gap-x-12 gap-y-5 text-sm md:grid-cols-2", className)}>
      {items.map(([keys, what], i) => (
        <Reveal key={what} delay={i * 0.05} className="grid grid-cols-[5.5rem_1fr] items-center">
          <dt>
            <KbdGroup>
              {keys.map((k) => (
                <Kbd key={k}>{tr(k)}</Kbd>
              ))}
            </KbdGroup>
          </dt>
          <dd className="text-muted-foreground">{tr(what)}</dd>
        </Reveal>
      ))}
    </dl>
  )
}

function Actions() {
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      {/* Until there's a Mac app to link to. One toast, however often it's pressed. */}
      <Button size="lg" className="rounded-full px-4" onClick={() => toast(t("Coming Soon!"), { id: "mac" })}>
        <AppleLogo className="-mt-0.5" /> {t("Download for Mac")}
      </Button>
      <Button size="lg" className={cn(GLOSS, "px-4")} nativeButton={false} render={<a href={LOGIN} />}>
        <GlobeIcon /> {t("Use the web version")}
      </Button>
    </div>
  )
}

/** Goes to a part of the page and leaves the address as it is. */
function scrollToSection(e: React.MouseEvent<HTMLAnchorElement>) {
  // Opening it in a new tab still works.
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  const id = e.currentTarget.hash.slice(1)
  const section = document.getElementById(id)
  if (!section) return scrollTo({ top: 0 })
  section.scrollIntoView()
  // As a followed link would, so the keyboard carries on from there.
  section.tabIndex = -1
  section.focus({ preventScroll: true })
}

function Nav() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"))
  const toggle = () => {
    setDark(!dark)
    document.documentElement.classList.toggle("dark", !dark)
    document.querySelector("meta[name=theme-color]")?.setAttribute("content", dark ? "#2ba3fb" : "#1b5583")
    localStorage.setItem(THEME_KEY, dark ? "light" : "dark")
  }
  return (
    <>
    {/* A new strip for each theme, as Safari keeps the colour of the old one. */}
    <SkyEdge key={String(dark)} />
    {/* No blur on touch screens: redrawing it for every scrolled frame makes the bar flicker. */}
    <div className="sticky top-0 z-40 mx-auto will-change-transform max-w-5xl px-3 pt-2 sm:px-6">
      <nav aria-label={t("Main")} className="flex items-center gap-5 rounded-full border bg-background/75 py-1.5 pr-1.5 pl-3.5 text-sm text-muted-foreground shadow-sm backdrop-blur-lg pointer-coarse:bg-background/95 pointer-coarse:backdrop-blur-none">
        <a href="#top" onClick={scrollToSection} className="mr-auto flex items-center gap-2 font-semibold tracking-tight whitespace-nowrap text-foreground">
          <img src={ICON} alt="" width={20} height={20} /> SkyHop
        </a>
        <a href="#features" onClick={scrollToSection} className={cn(LINK, "max-sm:hidden")}>
          {t("Features")}
        </a>
        <a href="#controls" onClick={scrollToSection} className={cn(LINK, "max-sm:hidden")}>
          {t("Controls")}
        </a>
        <a href={REPO} target="_blank" rel="noreferrer" className={cn(LINK, "max-sm:hidden")}>
          GitHub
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
