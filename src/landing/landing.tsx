import { useEffect } from "react"
import { GlobeIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { t, useLang } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { FindCard, LanguageCard, RouteCard, SkyCard, StayCard, WaysCard } from "./cards"
import { Demo } from "./demo"
import { Destinations } from "./destinations"
import { DownloadButton } from "./download-button"
import { Flight } from "./flight/flight"
import { Footer, GLOSS, ICON, LOGIN, Nav, Notices, openAtPart } from "./frame"
import { Reveal } from "./parts"
import { Pricing } from "./pricing"
import { Questions } from "./questions"
import { Sky } from "./sky"
import { Sources } from "./sources"
import { COMPUTER } from "./system"

const SECTION = "mx-auto max-w-5xl px-4 py-16 sm:px-6 sm:py-20"

export function Landing() {
  const lang = useLang()
  useEffect(() => {
    document.title = `SkyHop - ${t("Plan your trip with AI")}`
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
          <h1 className="mt-7 text-4xl font-bold tracking-tighter sm:text-5xl">SkyHop</h1>
          <p className="mt-2.5 text-xl font-semibold tracking-tight text-muted-foreground sm:text-2xl">{t("Plan your trip with AI")}</p>
          <p className="mt-4 text-sm text-muted-foreground">{t("Save places, sort them into days, get the best route.")}</p>
          <Actions />
        </header>
        <Reveal>
          <Demo />
        </Reveal>

        <Separator className="mx-auto max-w-5xl" />
        <Sources className={SECTION} />

        <Separator className="mx-auto max-w-5xl" />
        <section data-part="features" className={cn(SECTION, "outline-none")}>
          <Reveal>
            <h2 className="text-lg font-semibold tracking-tight">{t("Plan it in minutes")}</h2>
          </Reveal>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:gap-8">
            {[RouteCard, SkyCard, WaysCard, FindCard, StayCard, LanguageCard].map((Feature, i) => (
              <Reveal key={i} delay={(i % 2) * 0.08} className="h-full">
                <Feature />
              </Reveal>
            ))}
          </div>
        </section>

        <Separator className="mx-auto max-w-5xl" />
        <Destinations className={SECTION} />

        <Separator className="mx-auto max-w-5xl" />
        <Pricing className={SECTION} />

        <Separator className="mx-auto max-w-5xl" />
        <Questions className={SECTION} />

        <Separator className="mx-auto max-w-5xl" />
        <Closing />
      </main>

      <Footer />
      </Flight>
      <Notices />
    </div>
  )
}

/** Why it's worth using, and one more way in. */
function Closing() {
  return (
    <section className="px-4 py-20 sm:px-6 sm:py-28">
      <Reveal className="flex flex-col items-center text-center">
        <h2 className="text-3xl font-bold tracking-tighter text-balance sm:text-4xl">{t("Spend less time planning the trip")}</h2>
        <p className="mt-4 max-w-md text-balance text-muted-foreground">
          {t("Good trips get lost in open tabs and saved videos. SkyHop puts every place on one map and works out the days for you.")}
        </p>
        <Actions />
      </Reveal>
    </section>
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
