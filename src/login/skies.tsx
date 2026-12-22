import big from "@/landing/clouds/cloud-1.webp"
import small from "@/landing/clouds/cloud-2.webp"
import long from "@/landing/clouds/cloud-3.webp"
import { cn } from "@/lib/utils"

type Cloud = { src: string; ratio: string; className: string; drift: number }
const BIG = { src: big, ratio: "628 / 285" }
const SMALL = { src: small, ratio: "458 / 254" }
const LONG = { src: long, ratio: "812 / 265" }

const DAY: Cloud[] = [
  { ...SMALL, className: "top-[9%] left-[12%] w-[30%] opacity-80 max-lg:hidden", drift: 29 },
  { ...LONG, className: "top-[20%] right-[-18%] w-[78%]", drift: 26 },
  { ...BIG, className: "top-[46%] left-[-22%] w-[82%]", drift: 32 },
  { ...SMALL, className: "top-[52%] right-[8%] w-[32%] opacity-85 max-lg:hidden", drift: 21 },
  { ...LONG, className: "bottom-[-7%] right-[-24%] w-[112%] max-lg:hidden", drift: 34 },
]

const SUNSET: Cloud[] = [
  { ...SMALL, className: "top-[8%] right-[14%] w-[28%] opacity-80 max-lg:hidden", drift: 28 },
  { ...BIG, className: "top-[17%] left-[-20%] w-[72%]", drift: 31 },
  { ...LONG, className: "top-[44%] right-[-26%] w-[84%]", drift: 25 },
  { ...SMALL, className: "top-[64%] left-[8%] w-[34%] max-lg:hidden", drift: 22 },
  { ...LONG, className: "bottom-[-6%] left-[-20%] w-[116%] max-lg:hidden", drift: 35 },
]

/** Half the window on a computer; on a phone, a strip along the top that melts into the page and fades when it's not its turn. */
const SKY =
  "pointer-events-none absolute top-0 -z-10 overflow-hidden max-lg:inset-x-0 max-lg:h-72 max-lg:mask-[linear-gradient(#000_35%,transparent)] max-lg:transition-opacity max-lg:duration-300 max-lg:ease-out lg:h-full lg:w-1/2 motion-reduce:transition-none"

export const DaySky = ({ shown }: { shown: boolean }) => (
  <div
    aria-hidden
    className={cn(SKY, "bg-linear-to-b from-[#2ba3fb] via-[#7fcbff] to-[#d9f1ff] lg:right-0 dark:from-[#1b5583] dark:via-[#1d3a52] dark:to-[#16181b]", !shown && "max-lg:opacity-0")}
  >
    {/* The clouds move a little with the form, then settle. */}
    <div className={cn("auth-slide absolute inset-0", !shown && "lg:translate-x-16")}>
      {DAY.map((c, i) => (
        <img
          key={i}
          src={c.src}
          alt=""
          draggable={false}
          style={{ animationDuration: `${c.drift}s`, aspectRatio: c.ratio }}
          className={cn("absolute max-w-none animate-cloud dark:opacity-60 dark:brightness-50 dark:saturate-150", c.className)}
        />
      ))}
    </div>
  </div>
)

export const SunsetSky = ({ shown }: { shown: boolean }) => (
  <div
    aria-hidden
    className={cn(SKY, "bg-linear-to-b from-[#6a4796] via-[#d56d83] via-40% to-[#ffd9a0] lg:left-0 dark:brightness-75", !shown && "max-lg:opacity-0")}
  >
    <div className="absolute inset-0 bg-linear-to-b from-transparent from-40% via-[#ff9a62] via-68% to-transparent opacity-80" />
    <div className="sun absolute top-[57%] left-[54%] size-24 rounded-full max-lg:top-[40%] max-lg:left-[72%] max-lg:size-14" />
    <div className={cn("auth-slide absolute inset-0", !shown && "lg:-translate-x-16")}>
      {SUNSET.map((c, i) => (
        <div
          key={i}
          style={{ "--cloud": `url("${c.src}")`, animationDuration: `${c.drift}s`, aspectRatio: c.ratio } as React.CSSProperties}
          className={cn("cloud-sunset absolute animate-cloud", c.className)}
        />
      ))}
    </div>
  </div>
)
