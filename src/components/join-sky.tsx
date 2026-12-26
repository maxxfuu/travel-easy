import { AvatarGroup } from "@/components/ui/avatar"
import { UserAvatar } from "@/components/user-avatar"
import type { Invitation } from "@shared/api"
import { contentsOf } from "@/lib/join"
import { nameOr } from "@/lib/library"
import { cn } from "@/lib/utils"
import { BLUE_SKY, NIGHT_CLOUD } from "@/landing/clouds/colors"
import big from "@/landing/clouds/cloud-1.webp"
import small from "@/landing/clouds/cloud-2.webp"
import long from "@/landing/clouds/cloud-3.webp"

/** How long the clouds take, as in index.css. */
export const CLOSE_MS = 900
export const PART_MS = 1300

type Cloud = { src: string; ratio: string; className: string; drift: number }
const BIG = { src: big, ratio: "628 / 285" }
const SMALL = { src: small, ratio: "458 / 254" }
const LONG = { src: long, ratio: "812 / 265" }

// Each side reaches past the middle, so together they close the sky. The last ones are in front.
const LEFT: Cloud[] = [
  { ...SMALL, className: "top-[5%] left-[4%] w-[22%] opacity-80", drift: 29 },
  { ...LONG, className: "top-[12%] left-[-16%] w-[66%] max-sm:w-[130%]", drift: 34 },
  { ...BIG, className: "top-[34%] left-[-14%] w-[62%] max-sm:w-[120%]", drift: 27 },
  { ...LONG, className: "bottom-[8%] left-[-20%] w-[84%] max-sm:w-[170%]", drift: 31 },
  { ...BIG, className: "bottom-[-14%] left-[-8%] w-[68%] max-sm:bottom-[-4%] max-sm:w-[130%]", drift: 24 },
]
const RIGHT: Cloud[] = [
  { ...SMALL, className: "top-[9%] right-[9%] w-[19%] opacity-75", drift: 25 },
  { ...BIG, className: "top-[13%] right-[-17%] w-[58%] max-sm:top-[20%] max-sm:w-[120%]", drift: 32 },
  { ...LONG, className: "top-[40%] right-[-18%] w-[72%] max-sm:w-[150%]", drift: 28 },
  { ...BIG, className: "bottom-[4%] right-[-18%] w-[70%] max-sm:bottom-[14%] max-sm:w-[130%]", drift: 35 },
  { ...LONG, className: "bottom-[-12%] right-[-14%] w-[86%] max-sm:bottom-[-3%] max-sm:w-[170%]", drift: 30 },
]

/** Fetched while the code is being typed, so that they don't come in one by one. */
export function loadClouds() {
  for (const src of [big, small, long]) new Image().src = src
}

const Side = ({ clouds, className }: { clouds: Cloud[]; className: string }) => (
  <div className={cn("join-side absolute inset-0", className)}>
    {clouds.map((c, i) => (
      <img
        key={i}
        src={c.src}
        alt=""
        draggable={false}
        style={{ animationDuration: `${c.drift}s`, aspectRatio: c.ratio }}
        className={cn("absolute max-w-none", c.className)}
      />
    ))}
  </div>
)

/** Clouds that close over the app from both sides, with the itinerary being joined in the middle. `parting` slides them aside again. */
export const JoinSky = ({ invite, parting }: { invite: Invitation; parting: boolean }) => (
  <div data-parting={parting || undefined} className="join-sky ph-no-capture fixed inset-0 z-100 overflow-hidden data-parting:pointer-events-none">
    <div aria-hidden className={cn("join-back absolute inset-0", BLUE_SKY)} />
    {/* Faded together: they overlap, and would show through each other. */}
    <div aria-hidden className={cn("absolute inset-0", NIGHT_CLOUD)}>
      <Side clouds={LEFT} className="join-left" />
      <Side clouds={RIGHT} className="join-right" />
    </div>
    <div role="status" className="join-card absolute inset-0 grid place-items-center p-6">
      <div className="grid max-w-sm min-w-0 justify-items-center gap-3 rounded-2xl bg-popover px-8 py-6 text-center text-popover-foreground shadow-xl shadow-black/10 ring-1 ring-foreground/10">
        <p className="max-w-full truncate text-xl font-semibold tracking-tight">{nameOr(invite.name)}</p>
        <AvatarGroup role="img" aria-label={invite.people.map((p) => p.name).join(", ")}>
          {invite.people.map((person, i) => (
            // Over the one before it, or its outline would be hidden.
            <span key={i} title={person.name} className="relative block rounded-full ring-2 ring-popover">
              <UserAvatar user={person} className="size-10 text-sm" />
            </span>
          ))}
        </AvatarGroup>
        <p className="text-sm text-muted-foreground">{contentsOf(invite)}</p>
      </div>
    </div>
  </div>
)
