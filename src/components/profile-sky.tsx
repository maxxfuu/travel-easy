import big from "@/landing/clouds/cloud-1.webp"
import small from "@/landing/clouds/cloud-2.webp"
import long from "@/landing/clouds/cloud-3.webp"
import { cn } from "@/lib/utils"

/** `part` is how far each cloud slides aside while scrolling, and `rise` how much it lags behind the page. */
const CLOUDS = [
  { src: long, className: "top-2 left-[-9rem] w-[34rem] max-sm:left-[-15rem] max-sm:w-[24rem]", part: -170, rise: 90, drift: 26 },
  { src: big, className: "top-[-1rem] right-[-8rem] w-[30rem] max-sm:right-[-13rem] max-sm:w-[22rem]", part: 170, rise: 120, drift: 32 },
  { src: small, className: "top-[8.5rem] left-[7%] w-52 opacity-90 max-sm:hidden", part: -110, rise: 40, drift: 20 },
  { src: small, className: "top-[9.5rem] right-[9%] w-44 -scale-x-100 opacity-85 max-sm:hidden", part: 110, rise: 30, drift: 23 },
  { src: small, className: "top-0 left-[43%] w-40 opacity-75 max-sm:hidden", part: -30, rise: 150, drift: 29 },
]

/** The landing page's sky, over the top of the profile. Clouds drift in from the sides, and part when scrolling. */
export const ProfileSky = () => (
  <div
    aria-hidden
    className="profile-sky pointer-events-none absolute inset-x-0 top-0 -z-10 h-[21rem] overflow-hidden bg-linear-to-b from-[#2ba3fb] via-[#7fcbff] to-[#d9f1ff] mask-[radial-gradient(130%_100%_at_50%_0%,#000_38%,rgb(0_0_0/0.82)_54%,rgb(0_0_0/0.45)_72%,rgb(0_0_0/0.14)_87%,transparent)] dark:from-[#1b5583] dark:via-[#1d3a52] dark:to-[#101316]"
  >
    {CLOUDS.map(({ src, className, part, rise, drift }, i) => (
      <div key={i} className="profile-cloud absolute inset-0" style={{ "--part": `${part}px`, "--rise": `${rise}px`, "--from": part < 0 ? "-60%" : "60%", "--wait": `${60 + i * 40}ms` } as React.CSSProperties}>
        <div className="absolute inset-0">
          <img
            src={src}
            alt=""
            draggable={false}
            style={{ animationDuration: `${drift}s` }}
            className={cn("absolute max-w-none dark:opacity-60 dark:brightness-50 dark:saturate-150", className)}
          />
        </div>
      </div>
    ))}
  </div>
)
