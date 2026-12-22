import { useEffect, useRef } from "react"
import { BedDoubleIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, ExternalLinkIcon, PlusIcon } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import type { Sojourn } from "@/hooks/use-sojourn"
import { distanceKm, formatDayDate, formatDistance } from "@/lib/geo"
import { skipMotion } from "@/lib/motion"
import { airbnbUrl, hotelsUrl, type Region, type Stay } from "@/lib/sojourn"
import type { Candidate, Place } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Card height + padding; the map keeps the area clear of this strip. */
export const SOJOURN_HEIGHT = 230

/** Places to stay in the chosen area, docked to the bottom of the map. */
export function SojournCarousel({
  region,
  sojourn,
  places,
  onSave,
}: {
  region: Region
  sojourn: Sojourn
  places: Place[]
  onSave: (stay: Candidate) => void
}) {
  const { stayId, selectStay, selectRegion } = sojourn
  const regions = sojourn.regions ?? []
  const index = regions.indexOf(region)
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!stayId) return
    const card = scrollerRef.current?.querySelector<HTMLElement>(`[data-stay-id="${stayId}"]`)
    card?.scrollIntoView({ behavior: skipMotion() ? "instant" : "smooth", inline: "center", block: "nearest" })
  }, [stayId])

  const dates = region.checkIn && region.checkOut ? `${formatDayDate(region.checkIn)} to ${formatDayDate(region.checkOut)}` : null

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1000] flex flex-col gap-2 px-3 pb-6">
      <div className="pointer-events-auto flex max-w-full items-center gap-2 self-center rounded-full border border-border bg-background/95 py-1 pr-1 pl-3 shadow-md backdrop-blur">
        <span className="truncate text-sm font-medium">{region.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
          Area {index + 1} of {regions.length}
        </span>
        <div className="flex gap-0.5">
          <Button size="icon-sm" variant="ghost" className="rounded-full" aria-label="Previous area" disabled={index <= 0} onClick={() => selectRegion(regions[index - 1].id)}>
            <ChevronLeftIcon />
          </Button>
          <Button
            size="icon-sm"
            className="rounded-full bg-[#1a73e8] text-white hover:bg-[#1765cc]"
            aria-label="Next area"
            disabled={index === regions.length - 1}
            onClick={() => selectRegion(regions[index + 1].id)}
          >
            <ChevronRightIcon />
          </Button>
        </div>
      </div>

      <div
        // A new area starts from its first card.
        key={region.id}
        ref={scrollerRef}
        className="pointer-events-auto mx-auto flex max-w-full snap-x gap-3 overflow-x-auto px-1 py-1 [scrollbar-width:none]"
      >
        <div className="flex w-60 shrink-0 snap-center flex-col gap-1.5 rounded-xl border border-border bg-background p-3 shadow-lg">
          <span className="text-sm font-semibold">Homes and live prices</span>
          <span className="text-xs text-muted-foreground">{dates ?? "Date your days to search for the right nights."}</span>
          <div className="mt-auto grid gap-1.5">
            <SearchLink href={airbnbUrl(region)}>Airbnb in {region.name}</SearchLink>
            <SearchLink href={hotelsUrl(region)}>Google Hotels in {region.name}</SearchLink>
          </div>
        </div>
        {region.stays.map((s) => (
          <StayCard
            key={s.id}
            stay={s}
            region={region}
            active={s.id === stayId}
            saved={places.some((p) => p.name === s.name && distanceKm(p, s) < 0.1)}
            onSelect={() => selectStay(s.id)}
            onSave={() => onSave({ name: s.name, address: s.address, lat: s.lat, lng: s.lng })}
          />
        ))}
      </div>
    </div>
  )
}

const SearchLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <a
    href={href}
    target="_blank"
    rel="noreferrer"
    className="flex items-center justify-between gap-2 rounded-md border border-border px-2 py-1.5 text-xs font-medium hover:bg-muted"
  >
    <span className="truncate">{children}</span>
    <ExternalLinkIcon className="size-3 shrink-0" />
  </a>
)

function StayCard({
  stay,
  region,
  active,
  saved,
  onSelect,
  onSave,
}: {
  stay: Stay
  region: Region
  active: boolean
  saved: boolean
  onSelect: () => void
  onSave: () => void
}) {
  return (
    <div
      data-stay-id={stay.id}
      className={cn(
        "flex w-60 shrink-0 snap-center flex-col gap-2 rounded-xl border bg-background p-3 shadow-lg",
        active ? "border-[#1a73e8] ring-2 ring-[#1a73e8]/30" : "border-border",
      )}
    >
      <button type="button" aria-pressed={active} onClick={onSelect} className="grid flex-1 content-start gap-1 text-left">
        <span className="line-clamp-2 text-sm font-semibold">{stay.name}</span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <BedDoubleIcon className="size-3.5 shrink-0" />
          <span className="truncate">
            {stay.kind} · {formatDistance(stay.km)} from {region.name}
          </span>
        </span>
      </button>
      <div className="flex gap-1.5">
        <a
          href={hotelsUrl(region, stay)}
          target="_blank"
          rel="noreferrer"
          aria-label={`Prices for ${stay.name} on Google Hotels`}
          className={cn(buttonVariants({ size: "sm", variant: "outline" }), "flex-1")}
        >
          Prices
          <ExternalLinkIcon />
        </a>
        <Button size="sm" className="flex-1" variant={saved ? "outline" : "default"} disabled={saved} onClick={onSave}>
          {saved ? <CheckIcon /> : <PlusIcon />}
          {saved ? "Saved" : "Save"}
        </Button>
      </div>
    </div>
  )
}
