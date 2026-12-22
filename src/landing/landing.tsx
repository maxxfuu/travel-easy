import { useState } from "react"
import { GlobeIcon, MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { cn } from "@/lib/utils"
import { FindCard, MealsCard, NotesCard, RouteCard, SortCard, WaysCard } from "./cards"
import { Demo } from "./demo"
import { Flight } from "./flight/flight"
import { Reveal } from "./parts"
import { Sky, SkyEdge } from "./sky"

/** The planner itself. */
const APP = "/app"
const ICON = "/app-icon.svg"
const REPO = "https://github.com/maxxfuu/travel-easy"
const THEME_KEY = "travel-easy:landing-theme"

/** For fingers, shown instead of CONTROLS on touch screens. */
const TOUCH_CONTROLS: [string[], string][] = [
  [["Pinch"], "Zoom the map"],
  [["Swipe"], "Browse a day's stops"],
  [["Tap"], "Fold a day or category"],
  [["•••"], "Move, plan or add notes"],
]

const CONTROLS: [string[], string][] = [
  [["⌘", "B"], "Toggle sidebar"],
  [["←", "→"], "Previous / next stop"],
  [["Scroll"], "Zoom the map"],
  [["Drag"], "Move to a category"],
  [["Click"], "Fold a day or category"],
  [["Drag edge"], "Resize sidebar"],
]

const SOURCES = [
  ["OpenStreetMap", "https://www.openstreetmap.org/copyright"],
  ["OpenFreeMap", "https://openfreemap.org"],
  ["Transitous", "https://transitous.org"],
  ["OSRM", "https://project-osrm.org"],
  ["Wikimedia", "https://commons.wikimedia.org"],
]

/** Polished metal: a sheen across the middle and a bright top edge. */
const GLOSS =
  "rounded-full border-0 bg-transparent hover:bg-transparent bg-(image:--gloss) text-foreground shadow-(--gloss-edge) transition-[filter,scale] hover:brightness-104 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:hover:brightness-125"

const LINK = "transition-colors duration-150 hover:text-foreground"
const SECTION = "mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20"

export function Landing() {
  return (
    <div className="relative isolate min-h-dvh overflow-x-clip bg-background">
      <Sky />
      <Nav />
      <Flight>
      <main>
        <header className="flex flex-col items-center px-4 pt-16 pb-14 text-center sm:pt-20 sm:pb-16 transition-[opacity,translate] duration-500 ease-out starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0">
          <img className="rounded-2xl shadow-lg shadow-primary/30" src={ICON} alt="" width={68} height={68} />
          <h1 className="mt-7 text-4xl font-bold tracking-tighter sm:text-5xl">Travel Easy.</h1>
          <p className="mt-2.5 text-xl font-semibold tracking-tight text-muted-foreground sm:text-2xl">Your whole trip on one map.</p>
          <p className="mt-4 text-sm text-muted-foreground">Save places, sort them into days, get the best route.</p>
          <Actions />
          <p className="mt-4 text-xs text-muted-foreground">Free. No account needed.</p>
        </header>
        <Reveal>
          <Demo />
        </Reveal>

        <Separator className="mx-auto max-w-5xl" />
        <section id="features" className={SECTION}>
          <Reveal>
            <h2 className="text-lg font-semibold tracking-tight">Plan it in minutes</h2>
          </Reveal>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:gap-8">
            {[FindCard, SortCard, RouteCard, WaysCard, MealsCard, NotesCard].map((Feature, i) => (
              <Reveal key={i} delay={(i % 2) * 0.08} className="h-full">
                <Feature />
              </Reveal>
            ))}
          </div>
        </section>

        <Separator className="mx-auto max-w-5xl" />
        <section id="controls" className={cn(SECTION, "grid gap-8 sm:grid-cols-[12rem_1fr]")}>
          <Reveal>
            <h2 className="text-lg font-semibold tracking-tight">Controls</h2>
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
            <img src={ICON} alt="" width={18} height={18} /> Travel Easy
          </span>
          <span>
            Made with{" "}
            <svg viewBox="0 0 24 24" role="img" aria-label="love" className="inline size-2.5 fill-[#ea4335] align-[-0.05em]">
              <path d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54z" />
            </svg>{" "}
            by{" "}
            <a href="https://maxxfuu.com" target="_blank" rel="noreferrer" className={LINK}>
              Max Fu
            </a>
          </span>
        </div>
        <a href={REPO} target="_blank" rel="noreferrer" className={LINK}>
          GitHub
        </a>
        <span>Times shown are examples.</span>
        <span className="flex flex-wrap gap-x-3 gap-y-1 sm:ml-auto">
          Built on
          {SOURCES.map(([name, href]) => (
            <a key={name} href={href} target="_blank" rel="noreferrer" className={LINK}>
              {name}
            </a>
          ))}
        </span>
        </Reveal>
      </footer>
      </Flight>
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
                <Kbd key={k}>{k}</Kbd>
              ))}
            </KbdGroup>
          </dt>
          <dd className="text-muted-foreground">{what}</dd>
        </Reveal>
      ))}
    </dl>
  )
}

const AppleLogo = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className="-mt-0.5">
    <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
  </svg>
)

function Actions() {
  return (
    <div className="mt-8 flex flex-wrap justify-center gap-3">
      {/* Goes nowhere until there's a Mac app to link to. */}
      <Button size="lg" className="rounded-full px-4">
        <AppleLogo /> Download for Mac
      </Button>
      <Button size="lg" className={cn(GLOSS, "px-4")} nativeButton={false} render={<a href={APP} />}>
        <GlobeIcon /> Use the web version
      </Button>
    </div>
  )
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
      <nav aria-label="Main" className="flex items-center gap-5 rounded-full border bg-background/75 py-1.5 pr-1.5 pl-3.5 text-sm text-muted-foreground shadow-sm backdrop-blur-lg pointer-coarse:bg-background/95 pointer-coarse:backdrop-blur-none">
        <a href="#top" className="mr-auto flex items-center gap-2 font-semibold tracking-tight whitespace-nowrap text-foreground">
          <img src={ICON} alt="" width={20} height={20} /> Travel Easy
        </a>
        <a href="#features" className={cn(LINK, "max-sm:hidden")}>
          Features
        </a>
        <a href="#controls" className={cn(LINK, "max-sm:hidden")}>
          Controls
        </a>
        <a href={REPO} target="_blank" rel="noreferrer" className={cn(LINK, "max-sm:hidden")}>
          GitHub
        </a>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="rounded-full" onClick={toggle} aria-label={dark ? "Use light theme" : "Use dark theme"}>
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
          <Button className={cn(GLOSS, "px-3.5")} nativeButton={false} render={<a href={APP} />}>
            <span>
              Open<span className="max-[22.5rem]:hidden"> web version</span>
            </span>
          </Button>
        </div>
      </nav>
    </div>
    </>
  )
}
