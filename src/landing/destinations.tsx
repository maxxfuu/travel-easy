import { useState } from "react"
import { useReducedMotion } from "motion/react"
import { msg, t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { PlayButton, Reveal } from "./parts"
import { Athens, Giza, Kyoto, Porto, Rio, Shanghai, Taipei, Zermatt } from "./scenes"

const DESTINATIONS = [
  { Scene: Taipei, name: msg("Taipei, Taiwan"), text: msg("Night markets, hot springs and green hills a metro ride away.") },
  { Scene: Shanghai, name: msg("Shanghai, China"), text: msg("A skyline over the river, and soup dumplings in the old lanes.") },
  { Scene: Porto, name: msg("Porto, Portugal"), text: msg("Tiled houses, tall bridges and port wine by the water.") },
  { Scene: Athens, name: msg("Athens, Greece"), text: msg("Ancient temples above a city that eats late.") },
  { Scene: Zermatt, name: msg("Zermatt, Switzerland"), text: msg("Mountain trains, a village without cars and the Matterhorn.") },
  { Scene: Kyoto, name: msg("Kyoto, Japan"), text: msg("Red gates, quiet temples and lunch at the market.") },
  { Scene: Rio, name: msg("Rio de Janeiro, Brazil"), text: msg("Christ the Redeemer up on the hill, and the beach below.") },
  { Scene: Giza, name: msg("Giza, Egypt"), text: msg("The Sphinx and the pyramids, right at the edge of the city.") },
]

/** Places to go, passing by in a loop. With reduced motion they stand still, to be scrolled by hand. */
export function Destinations({ className }: { className?: string }) {
  const still = useReducedMotion() ?? false
  const [playing, setPlaying] = useState(true)
  const title = t("Where to next?")
  return (
    <section data-part="destinations" className="py-16 outline-none sm:py-20">
      <Reveal className={cn("flex items-center justify-between py-0! sm:py-0!", className)}>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {!still && <PlayButton className="text-muted-foreground" playing={playing} onClick={() => setPlaying((p) => !p)} what={title} />}
      </Reveal>
      {/* No wider than one round of cards, or the end of the loop would show. */}
      <div
        tabIndex={still ? 0 : undefined}
        role={still ? "region" : undefined}
        aria-label={still ? title : undefined}
        data-paused={!playing || undefined}
        className={cn("mx-auto mt-8 flex max-w-[150rem] py-2 mask-[linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]", still ? "overflow-x-auto" : "overflow-hidden")}
      >
        {[false, true].slice(0, still ? 1 : 2).map((copy) => (
          <ul
            key={String(copy)}
            aria-hidden={copy || undefined}
            className={cn("flex shrink-0 gap-5 pr-5", !still && "animate-marquee")}
          >
            {DESTINATIONS.map(({ Scene, name, text }) => (
              <li key={name} className="flex w-72 flex-col overflow-hidden rounded-xl bg-card text-card-foreground ring-1 ring-foreground/10">
                <Scene />
                <div className="grid gap-1 p-4">
                  <h3 className="font-medium">{t(name)}</h3>
                  <p className="text-[13px]/5 text-muted-foreground">{t(text)}</p>
                </div>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  )
}
