import { useReducedMotion } from "motion/react"
import { msg, t } from "@/lib/i18n"
import { STARTERS, starterLink } from "@/lib/starter"
import { cn } from "@/lib/utils"
import { useDock } from "./dock"
import { Reveal } from "./parts"
import { Agra, Athens, Banff, Giza, Hanoi, Kyoto, NewYork, Porto, Rio, Shanghai, Taipei, Zermatt } from "./scenes"

const DESTINATIONS = [
  { Scene: Taipei, to: "taipei", text: msg("Night markets, hot springs and green hills a metro ride away.") },
  { Scene: Shanghai, to: "shanghai", text: msg("A skyline over the river, and soup dumplings in the old lanes.") },
  { Scene: Porto, to: "porto", text: msg("Tiled houses, tall bridges and port wine by the water.") },
  { Scene: Agra, to: "agra", text: msg("The Taj Mahal at sunrise, and a red fort a little way up the river.") },
  { Scene: Athens, to: "athens", text: msg("Ancient temples above a city that eats late.") },
  { Scene: Zermatt, to: "zermatt", text: msg("Mountain trains, a village without cars and the Matterhorn.") },
  { Scene: Kyoto, to: "kyoto", text: msg("Red gates, quiet temples and lunch at the market.") },
  { Scene: NewYork, to: "newyork", text: msg("Lady Liberty, long walks in the park and pastrami on rye.") },
  { Scene: Rio, to: "rio", text: msg("Christ the Redeemer up on the hill, and the beach below.") },
  { Scene: Giza, to: "giza", text: msg("The Sphinx and the pyramids, right at the edge of the city.") },
  { Scene: Banff, to: "banff", text: msg("Turquoise lakes under snowy peaks, and hot springs after the hike.") },
  { Scene: Hanoi, to: "hanoi", text: msg("Old streets around a quiet lake, and coffee with egg.") },
] as const

/** Places to go, passing by in a loop. Each leads to a small trip there, after logging in. With reduced motion they stand still, to be scrolled by hand. */
export function Destinations({ className }: { className?: string }) {
  const still = useReducedMotion() ?? false
  const dock = useDock(still)
  const title = t("Where to next?")
  return (
    <section data-part="destinations" className="py-16 outline-none sm:py-20">
      <Reveal className={cn("py-0! sm:py-0!", className)}>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
      </Reveal>
      {/* No wider than one round of cards, or the end of the loop would show. */}
      <div
        tabIndex={still ? 0 : undefined}
        role={still ? "region" : undefined}
        aria-label={still ? title : undefined}
        // Tabbing to a card out of sight scrolls to it, and the loop only lines up from the start.
        onBlur={still ? undefined : (e) => (e.currentTarget.scrollLeft = 0)}
        {...dock}
        // The room above and below is for the card that grows, and its shadow.
        className={cn("mx-auto -mt-1 -mb-6 flex max-w-[150rem] pt-11 pb-8 select-none data-drag:cursor-grabbing data-drag:*:pointer-events-none mask-[linear-gradient(90deg,transparent,#000_6%,#000_94%,transparent)]", still ? "overflow-x-auto" : "touch-pan-y overflow-hidden")}
      >
        {[false, true].slice(0, still ? 1 : 2).map((copy) => (
          <ul
            key={String(copy)}
            aria-hidden={copy || undefined}
            className={cn("flex shrink-0 gap-5 pr-5", !still && "animate-marquee")}
          >
            {DESTINATIONS.map(({ Scene, to, text }) => (
              <li key={to} className="group flex w-72">
                <a
                  href={starterLink(to)}
                  draggable={false}
                  tabIndex={copy ? -1 : undefined}
                  className="flex w-full rounded-xl transition-[scale] duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring active:scale-[0.98] motion-reduce:active:scale-100"
                >
                  <div className="flex w-full origin-bottom flex-col overflow-hidden rounded-xl bg-card text-card-foreground ring-1 ring-foreground/10 transition-[transform,opacity,box-shadow] duration-200 ease-out group-data-dim:opacity-65 group-data-lit:shadow-lg motion-safe:[transform:translate(var(--aside,0px),calc(var(--near,0)*-8px))_scale(calc(1+var(--near,0)*0.1))]">
                    <Scene />
                    <div className="grid gap-1 p-4">
                      <h3 className="font-medium">{t(STARTERS[to])}</h3>
                      <p className="text-[13px]/5 text-muted-foreground">{t(text)}</p>
                    </div>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        ))}
      </div>
    </section>
  )
}
