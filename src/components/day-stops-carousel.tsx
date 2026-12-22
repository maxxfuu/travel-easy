import { useEffect, useRef } from "react"
import { ChevronLeftIcon, ChevronRightIcon, MapPinIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PhotoCredit } from "@/components/candidate-photo"
import { useSignatureDish } from "@/lib/dishes"
import { distanceKm, formatDayDate, formatDistance } from "@/lib/geo"
import { YelpLink } from "@/components/yelp-link"
import { isFoodCategory } from "@/lib/meals"
import { mapPreviewTile, usePlaceInfo } from "@/lib/place-info"
import type { Category, Day, Place } from "@/lib/types"
import { skipMotion } from "@/lib/motion"
import { cn } from "@/lib/utils"

/** Card height + padding; the map keeps pins clear of this strip. */
export const CAROUSEL_HEIGHT = 330

/**
 * Step-by-step cards for the focused day, docked to the bottom of the map.
 * Clicking a card (or Next / Previous) selects that stop, which flies the map to it.
 */
export function DayStopsCarousel({
  day,
  stops,
  categories,
  selectedId,
  onSelect,
}: {
  day: Day
  stops: Place[]
  categories: Category[]
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)
  const index = stops.findIndex((p) => p.id === selectedId)

  // Keep the active card in view.
  useEffect(() => {
    if (index < 0) return
    const card = scrollerRef.current?.querySelector<HTMLElement>(`[data-stop-index="${index}"]`)
    card?.scrollIntoView({ behavior: skipMotion() ? "instant" : "smooth", inline: "center", block: "nearest" })
  }, [index])

  const go = (delta: number) => {
    const next = index < 0 ? (delta > 0 ? 0 : stops.length - 1) : index + delta
    if (next >= 0 && next < stops.length) onSelect(stops[next].id)
  }

  const categoryOf = (p: Place) => categories.find((c) => c.id === p.categoryId)

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-[1000] flex flex-col gap-2 px-3 pb-6 transition-[opacity,translate] duration-250 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-y-0"
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(1)
        if (e.key === "ArrowLeft") go(-1)
      }}
    >
      <div className="pointer-events-auto flex items-center gap-2 self-center rounded-full border border-border bg-background/95 py-1 pr-1 pl-3 shadow-md backdrop-blur">
        <span className="text-sm font-medium">{day.name}</span>
        {day.date && <span className="text-xs text-muted-foreground">{formatDayDate(day.date)}</span>}
        <span className="text-xs text-muted-foreground tabular-nums">
          · {index < 0 ? `${stops.length} stop${stops.length === 1 ? "" : "s"}` : `Stop ${index + 1} of ${stops.length}`}
        </span>
        <div className="flex gap-0.5">
          <Button size="icon-sm" variant="ghost" className="rounded-full after:inset-x-0" aria-label="Previous stop" disabled={index === 0} onClick={() => go(-1)}>
            <ChevronLeftIcon />
          </Button>
          <Button
            size={index < 0 ? "sm" : "icon-sm"}
            className="rounded-full after:inset-x-0 bg-[#1a73e8] text-white hover:bg-[#1765cc]"
            aria-label={index < 0 ? "Start the day" : "Next stop"}
            disabled={index === stops.length - 1}
            onClick={() => go(1)}
          >
            {index < 0 && "Start"}
            <ChevronRightIcon />
          </Button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="pointer-events-auto mx-auto flex max-w-full snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-1 [scrollbar-width:none]"
      >
        {stops.map((p, i) => (
          <StopCard
            key={p.id}
            place={p}
            index={i}
            active={i === index}
            category={categoryOf(p)}
            leg={i > 0 ? formatDistance(distanceKm(stops[i - 1], p)) : null}
            onClick={() => onSelect(p.id)}
          />
        ))}
      </div>
    </div>
  )
}

function StopCard({
  place,
  index,
  active,
  category,
  leg,
  onClick,
}: {
  place: Place
  index: number
  active: boolean
  category?: Category
  leg: string | null
  onClick: () => void
}) {
  const isFood = isFoodCategory(category)
  const info = usePlaceInfo(place, { restaurant: isFood })
  const dish = useSignatureDish(place, isFood)
  const loading = info === undefined || dish === undefined
  // Yelp's photo is of the restaurant's own food; otherwise an example of the dish says more than a storefront.
  const dishPhoto = info?.yelpUrl ? undefined : dish?.photo
  const description = place.notes ?? info?.description ?? place.address

  return (
    // The Yelp link sits beside the button, because a link can't go inside one.
    <div
      className={cn(
        "relative flex w-72 shrink-0 snap-center transition-[translate,scale] duration-200 ease-out in-data-arrow-keys:transition-none has-[button:active]:scale-[0.98] motion-reduce:transition-none motion-reduce:has-[button:active]:scale-100",
        active ? "-translate-y-1" : "hover:-translate-y-0.5",
      )}
    >
    <button
      type="button"
      data-stop-index={index}
      aria-current={active ? "step" : undefined}
      onClick={onClick}
      className={cn(
        "group flex w-full flex-col overflow-hidden rounded-xl border bg-background text-left shadow-lg transition-[border-color,box-shadow] duration-150",
        active
          ? "border-[#1a73e8] ring-2 ring-[#1a73e8]/30"
          : "border-border",
      )}
    >
      <div className="relative h-32 w-full shrink-0 overflow-hidden bg-muted">
        {loading ? (
          <div className="size-full animate-pulse bg-muted" />
        ) : dishPhoto ? (
          <>
            <img src={dishPhoto.image} alt={dish?.name} loading="lazy" className="size-full object-cover" />
            <span className="absolute top-2 right-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white">
              Example photo
            </span>
            <PhotoCredit credit={dishPhoto.credit} />
          </>
        ) : info.image ? (
          <>
            <img src={info.image} alt="" loading="lazy" className="size-full object-cover" />
            {info.credit && <PhotoCredit credit={info.credit} />}
          </>
        ) : (
          <>
            {/* No photo found: show the map around the place instead. */}
            <img
              src={mapPreviewTile(place.lat, place.lng)}
              alt=""
              loading="lazy"
              className="size-full scale-150 object-cover"
            />
            <MapPinIcon className="absolute top-1/2 left-1/2 size-7 -translate-x-1/2 -translate-y-full fill-[#ea4335] text-[#b31412]" />
          </>
        )}
        <span className="absolute top-2 left-2 flex size-7 items-center justify-center rounded-full bg-[#ea4335] text-xs font-bold text-white shadow-md ring-2 ring-white tabular-nums">
          {index + 1}
        </span>
        {leg && (
          <span className="absolute right-2 bottom-2 rounded-full bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white tabular-nums">
            +{leg}
          </span>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 p-3">
        <span className="truncate text-sm font-semibold">{place.name}</span>
        <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          {category && <span className="size-2 shrink-0 rounded-full" style={{ background: category.color }} />}
          <span className="truncate">{info?.tagline ?? category?.name}</span>
        </span>
        {dish && (
          <span className="line-clamp-2 text-xs" title={`${dish.name}, ${dish.reason}`}>
            <span className="font-medium">Try: {dish.name}</span>
            <span className="text-muted-foreground"> · {dish.reason}</span>
          </span>
        )}
        <p className="line-clamp-2 text-xs leading-snug text-foreground/80">
          {loading && !place.notes ? <span className="text-muted-foreground">Loading details…</span> : description}
        </p>
      </div>
    </button>
    {info?.yelpUrl && <YelpLink href={info.yelpUrl} name={place.name} className="absolute top-24 left-2" />}
    </div>
  )
}
