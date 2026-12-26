import type { Member } from "@shared/api"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { AvatarGroup } from "@/components/ui/avatar"
import { UserAvatar } from "@/components/user-avatar"
import { t } from "@/lib/i18n"
import { usePeople } from "@/lib/presence"
import { cn } from "@/lib/utils"

/** Those who are here now first, so that they aren't behind the number. */
const rank = (person: Member) => (person.isActive ? 0 : person.isInvited ? 2 : 1)

/** Circles beside the name, which needs the room. With more people, the last one is a number. */
const CIRCLES = 3

/** Someone's picture, with a green dot while they have the itinerary open. */
const Face = ({ person, ring, className, style }: { person: Member; ring: string; className: string; style?: React.CSSProperties }) => (
  <span style={style} className="relative block shrink-0">
    <span className={cn("block rounded-full bg-background ring-2", ring)}>
      {/* Faded until they accept. */}
      <UserAvatar user={person} className={cn(className, person.isInvited && "*:opacity-50")} />
    </span>
    {person.isActive && <span aria-hidden className={cn("absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-green-500 ring-2", ring)} />}
  </span>
)

/** Who is in the open itinerary, from the first invitation on. Click it for everyone's name. */
export function TripPeople() {
  const people = usePeople()
  if (people.length === 0) return null
  const sorted = [...people].sort((a, b) => rank(a) - rank(b))
  const shown = people.length > CIRCLES ? CIRCLES - 1 : CIRCLES
  const more = people.length - shown
  const label = `${t("Participants: {n}", { n: people.filter((p) => !p.isInvited).length })}, ${t("{n} active", { n: people.filter((p) => p.isActive).length })}`
  return (
    <Popover>
      <PopoverTrigger
        aria-label={label}
        title={label}
        className="relative shrink-0 rounded-full outline-none transition-[scale] duration-150 ease-out after:absolute after:-inset-1.5 focus-visible:ring-3 focus-visible:ring-ring/50 active:scale-[0.96] motion-reduce:active:scale-100"
      >
        <AvatarGroup className="isolate -space-x-1">
          {sorted.slice(0, shown).map((person, i) => (
            // Each over the next one, or that would cover its dot.
            <Face key={i} person={person} style={{ zIndex: CIRCLES - i }} ring="ring-sidebar" className="size-6 text-[0.625rem] tracking-normal" />
          ))}
          {more > 0 && (
            <span className="relative flex size-6 items-center justify-center rounded-full bg-muted text-[0.625rem] font-medium tracking-normal text-muted-foreground tabular-nums ring-2 ring-sidebar">+{more}</span>
          )}
        </AvatarGroup>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-60 p-2">
        <ul className="grid gap-0.5">
          {sorted.map((person, i) => (
            <li key={i} className="flex items-center gap-2.5 px-1.5 py-1">
              <Face person={person} ring="ring-popover" className="size-7 text-xs" />
              <span className="min-w-0 flex-1 truncate font-medium">{person.name}</span>
              <span className="shrink-0 text-xs text-muted-foreground">{person.isActive ? t("Active") : person.isInvited ? t("Invited") : null}</span>
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}
