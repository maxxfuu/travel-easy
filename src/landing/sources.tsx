import { useRef, type RefObject } from "react"
import { UserIcon } from "lucide-react"
import { PlatformLogo } from "@/components/logos"
import { AnimatedBeam } from "@/components/ui/animated-beam"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { ICON } from "./frame"
import { Reveal } from "./parts"

const NODE = "relative z-10 grid size-14 place-items-center rounded-2xl border bg-card shadow-md shadow-primary/10"
/** Each beam sweeps the whole width at an even pace, so the one out to the traveler shows as the others arrive. */
const BEAM = { duration: 3, repeatDelay: 0.6, ease: "linear", pathColor: "var(--primary)" } as const
/** Seconds between the beams coming in. */
const APART = 0.2

/** What people post, going through SkyHop to the traveler. */
export function Sources({ className }: { className?: string }) {
  return (
    <section className={cn("grid items-center gap-10 md:grid-cols-2 md:gap-16", className)}>
      <Beams />
      <Reveal>
        <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">{t("Finds where the locals go")}</h2>
        <p className="mt-3 text-muted-foreground">{t("Tell Sky what you're in the mood for. It searches TikTok, Instagram and YouTube for places people recommend, then pins them on your map with a link to each post.")}</p>
      </Reveal>
    </section>
  )
}

function Beams() {
  const box = useRef<HTMLDivElement>(null)
  const tiktok = useRef<HTMLDivElement>(null)
  const instagram = useRef<HTMLDivElement>(null)
  const youtube = useRef<HTMLDivElement>(null)
  const skyhop = useRef<HTMLDivElement>(null)
  const you = useRef<HTMLDivElement>(null)
  const inputs: { platform: "tiktok" | "instagram" | "youtube"; ref: RefObject<HTMLDivElement | null>; from: string; to: string }[] = [
    { platform: "tiktok", ref: tiktok, from: "#25f4ee", to: "#fe2c55" },
    { platform: "instagram", ref: instagram, from: "#feda75", to: "#d62976" },
    { platform: "youtube", ref: youtube, from: "#ff8a8a", to: "#ff0000" },
  ]
  // Not in a Reveal: the beams measure where things are, which its scaling would throw off.
  return (
    <div
      ref={box}
      role="img"
      aria-label={t("Posts from TikTok, Instagram and YouTube going into SkyHop, and on to you")}
      className="relative mx-auto flex h-64 w-full max-w-md items-center justify-between"
    >
      <div className="flex h-full flex-col justify-between">
        {inputs.map(({ platform, ref }) => (
          <div key={platform} ref={ref} className={NODE}>
            <PlatformLogo platform={platform} className="size-6" />
          </div>
        ))}
      </div>
      <div ref={skyhop} className="relative z-10 rounded-[1.25rem] shadow-lg shadow-primary/30">
        <img src={ICON} alt="" width={80} height={80} className="rounded-[1.25rem]" />
      </div>
      <div ref={you} className={cn(NODE, "rounded-full")}>
        <UserIcon className="size-6" />
      </div>
      {inputs.map(({ platform, ref, from, to }, i) => (
        <AnimatedBeam key={platform} {...BEAM} containerRef={box} fromRef={ref} toRef={skyhop} delay={i * APART} gradientStartColor={from} gradientStopColor={to} />
      ))}
      <AnimatedBeam {...BEAM} containerRef={box} fromRef={skyhop} toRef={you} delay={APART} gradientStartColor="#7dd3fc" gradientStopColor="#0070e0" />
    </div>
  )
}
