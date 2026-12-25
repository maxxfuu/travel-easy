import { useLayoutEffect, useRef, useState } from "react"
import { ExternalLinkIcon, PlusIcon } from "lucide-react"
import { BookingTag } from "@/components/booking-tag"
import { CandidatePhoto } from "@/components/candidate-photo"
import { PlatformLogo } from "@/components/logos"
import { PlaceRating } from "@/components/place-rating"
import { SaveOptions } from "@/components/save-options"
import { Button } from "@/components/ui/button"
import { formatDateRange } from "@/lib/geo"
import { formatPrice } from "@/lib/hotels"
import { t } from "@/lib/i18n"
import { chatInset } from "@/lib/map-view"
import { PLATFORMS, type FoundSpot } from "@/lib/sky"
import { priceNow, type DatedHotel } from "@/lib/sky-chat"
import { cardOf } from "@/lib/spot-ready"
import type { Candidate, Category, Day } from "@/lib/types"

/** The pin and the search box, above and below the card. */
const AROUND = 134
/** A photo and the gap next to it. */
const PHOTO = 172
/** Narrower than this, the photo goes on top: @sm. */
const BESIDE = 384

/**
 * The card of a spot Sky found: a photo, what was said about it and where, and the same choices for saving it as the
 * search box gives. It's only shown once `useCardReady` says that all of it is here.
 */
export function SpotPopup({
  spot,
  categories,
  days,
  defaultDayIds,
  onSave,
  onNewCategory,
  onAddHotel,
  busy,
}: {
  spot: FoundSpot
  categories: Category[]
  days: Day[]
  defaultDayIds: string[]
  onSave: (place: Candidate, categoryId: string, dayIds: string[]) => void
  onNewCategory: (place: Candidate, dayIds: string[]) => void
  /** Puts it on the nights it was found for. */
  onAddHotel: () => void
  /** Sky is still changing the trip, and Undo has to know which changes are Sky's. */
  busy: boolean
}) {
  const [name, setName] = useState(spot.name)
  /** trivago's photo is gone, or can't be loaded. */
  const [isBroken, setBroken] = useState(false)
  /** With what finds its photo, and its address in the language someone reads. */
  const place = cardOf(spot)
  // As tall as fits between the search box and Sky's answer, as wide as its text needs, and no wider than the map.
  const card = useRef<HTMLDivElement>(null)
  const text = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const { innerHeight } = window
    card.current!.style.maxHeight = `${Math.max(innerHeight - chatInset(innerHeight) - AROUND, 180)}px`
    // Container queries keep it from fitting itself to what's in it.
    const { style } = text.current!
    style.flex = "none"
    style.width = "max-content"
    const needs = text.current!.offsetWidth + 1
    style.flex = style.width = ""
    card.current!.style.width = `min(${text.current!.previousElementSibling ? Math.max(needs + PHOTO, BESIDE) : needs}px, 38rem, 100vw - 5rem)`
    const map = document.querySelector(".map-chat")?.parentElement
    if (map) card.current!.style.maxWidth = `${map.clientWidth - 64}px`
  }, [])
  const { said, source, mustBook, hotel } = spot
  const booking = mustBook ? ("needed" as const) : undefined
  const named = () => ({ ...place, name: name.trim() || spot.name, booking })
  const platform = source && PLATFORMS[source.platform]
  return (
    <div ref={card} data-spot-card className="@container overflow-y-auto overscroll-contain font-sans">
      <div className="flex flex-col gap-3 @sm:flex-row">
        {hotel?.photo && !isBroken ? <HotelPhoto src={hotel.photo} name={hotel.name} onError={() => setBroken(true)} /> : <CandidatePhoto candidate={place} />}
        <div ref={text} className="grid min-w-0 flex-1 content-start gap-3">
          <div className="space-y-1">
            {hotel ? (
              <div className="text-sm font-medium text-foreground">{spot.name}</div>
            ) : (
              <input
                value={name}
                size={Math.max(spot.name.length, 12)}
                onChange={(e) => setName(e.target.value)}
                aria-label={t("Place name")}
                className="w-full rounded bg-transparent pr-5 text-sm font-medium text-foreground outline-none focus:ring-1 focus:ring-ring"
              />
            )}
            <PlaceRating googlePlaceId={place.googlePlaceId} />
            <div className="line-clamp-2 text-xs text-muted-foreground">{place.address}</div>
            <BookingTag booking={booking} />
            {hotel && <HotelPrice hotel={hotel} />}
            {said && <div className="text-xs text-foreground">{said}</div>}
            {source && (
              <a
                data-slot="source"
                className="flex w-fit max-w-full items-center gap-1.5 py-0.5 text-xs font-medium text-foreground! underline-offset-2 hover:underline"
                href={source.url}
                target="_blank"
                rel="noreferrer"
                aria-label={source.author ? t("{who} on {site}", { who: `@${source.author}`, site: platform! }) : t("See it on {site}", { site: platform! })}
              >
                <PlatformLogo platform={source.platform} className="size-3.5 shrink-0" />
                <span className="truncate">{source.author ? `@${source.author}` : platform}</span>
              </a>
            )}
          </div>
          {hotel ? (
            <Button size="sm" className="w-fit pointer-coarse:h-10" disabled={busy} focusableWhenDisabled onClick={onAddHotel}>
              <PlusIcon />
              {t("Add to itinerary")}
            </Button>
          ) : (
            <SaveOptions
              categories={categories}
              days={days}
              defaultDayIds={defaultDayIds}
              onSave={(categoryId, dayIds) => onSave(named(), categoryId, dayIds)}
              onNewCategory={(dayIds) => onNewCategory(named(), dayIds)}
            />
          )}
        </div>
      </div>
    </div>
  )
}

/** The same size as other photos. */
const HotelPhoto = ({ src, name, onError }: { src: string; name: string; onError: () => void }) => (
  <figure className="relative h-28 shrink-0 overflow-hidden rounded-md bg-muted @sm:h-auto @sm:min-h-28 @sm:w-40">
    <img src={src} alt={name} referrerPolicy="no-referrer" onError={onError} className="absolute inset-0 size-full object-cover" />
  </figure>
)

/** What it costs, for which nights, and where. A price from another day isn't shown, as it's probably wrong by now. */
function HotelPrice({ hotel }: { hotel: DatedHotel }) {
  const { stars, rating, checkIn, checkOut, url, name } = hotel
  const now = priceNow({ hotel })
  const about = [stars && t("{n}-star hotel", { n: stars }), rating && t("{rating}/10", { rating: rating.toFixed(1) }), formatDateRange(checkIn, checkOut)].filter(Boolean)
  return (
    <div className="space-y-1 text-xs text-muted-foreground tabular-nums">
      <div>{about.join(" · ")}</div>
      {now && (
        <div>
          <b className="text-sm font-semibold text-foreground">{formatPrice(now.night, now.currency)}</b> {t("a night")}
          {now.nights > 1 && ` · ${t("{price} total", { price: formatPrice(now.total, now.currency) })}`} {t("on {site}", { site: now.site })}
        </div>
      )}
      <a
        className="flex w-fit items-center gap-1 py-0.5 font-medium text-foreground! underline-offset-2 hover:underline"
        href={url}
        target="_blank"
        rel="noreferrer"
        aria-label={t("View the deal for {name} on trivago", { name })}
      >
        {t(now ? "View deal" : "Prices")}
        <ExternalLinkIcon className="size-3 text-[#1a73e8]" />
      </a>
    </div>
  )
}
