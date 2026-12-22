import { useEffect } from "react"
import { GlobeIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { Separator } from "@/components/ui/separator"
import { msg, t, tr, useLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { FindCard, LanguageCard, RouteCard, SortCard, StayCard, WaysCard } from "./cards"
import { Demo } from "./demo"
import { DownloadButton } from "./download-button"
import { Flight } from "./flight/flight"
import { Footer, GLOSS, ICON, LOGIN, Nav, Notices, openAtPart } from "./frame"
import { Reveal } from "./parts"
import { Sky } from "./sky"
import { COMPUTER } from "./system"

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

const SECTION = "mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20"

export function Landing() {
  const lang = useLang()
  useEffect(() => {
    document.title = `SkyHop – ${t("Plan your whole trip on one map")}`
  }, [lang])
  useEffect(() => {
    // Nothing here has an address of its own.
    if (location.hash) history.replaceState(history.state, "", location.pathname + location.search)
    openAtPart()
  }, [])
  return (
    <div className="relative isolate min-h-dvh overflow-x-clip bg-background">
      <Sky />
      <Nav parts />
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
        <section data-part="features" className={cn(SECTION, "outline-none")}>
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
        <section data-part="controls" className={cn(SECTION, "outline-none grid gap-8 sm:grid-cols-[12rem_1fr]")}>
          <Reveal>
            <h2 className="text-lg font-semibold tracking-tight">{t("Controls")}</h2>
          </Reveal>
          <Controls items={CONTROLS} className="pointer-coarse:hidden" />
          <Controls items={TOUCH_CONTROLS} className="hidden pointer-coarse:grid" />
        </section>
      </main>

      <Footer />
      </Flight>
      <Notices />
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
      {/* Phones and tablets only have the website. */}
      {COMPUTER && <DownloadButton computer={COMPUTER} />}
      <Button size="lg" className={COMPUTER ? cn(GLOSS, "px-4") : "rounded-full px-4"} nativeButton={false} render={<a href={LOGIN} />}>
        <GlobeIcon /> {t("Use the web version")}
      </Button>
    </div>
  )
}
