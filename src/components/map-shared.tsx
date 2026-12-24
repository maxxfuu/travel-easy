import { BookingTag } from "@/components/booking-tag"
import { GoogleMapsLogo } from "@/components/logos"
import { PlaceRating } from "@/components/place-rating"
import { PopupPhoto } from "@/components/popup-photo"
import { isFoodCategory, mealLabel } from "@/lib/meals"
import type { Category, Day, Place } from "@/lib/types"
import { t } from "@/lib/i18n"

/** The details shown when a pin is selected. `photo` is off where cards along the bottom already show one. */
export function PlacePopupContent({ place, category, days, photo }: { place: Place; category?: Category; days: Day[]; photo: boolean }) {
  const onDays = days.filter((d) => d.placeIds.includes(place.id))
  const mapsUrl = place.googlePlaceId
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}&query_place_id=${place.googlePlaceId}`
    : `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`
  return (
    <div className={photo ? "w-64 space-y-1 font-sans" : "max-w-64 space-y-1 font-sans"}>
      {photo && <PopupPhoto place={place} isFood={isFoodCategory(category)} />}
      <div className="flex items-center gap-1.5 text-[0.6875rem] font-medium tracking-wide uppercase" style={{ color: category?.color }}>
        <span className="size-2 shrink-0 rounded-full" style={{ background: category?.color }} />
        {[category?.name, mealLabel(place, category)].filter(Boolean).join(" · ")}
      </div>
      <div className="text-sm font-semibold text-foreground">{place.name}</div>
      <PlaceRating googlePlaceId={place.googlePlaceId} />
      <div className="text-xs text-muted-foreground">{place.address}</div>
      <BookingTag booking={place.booking} />
      {place.notes && <div className={`${photo ? "max-h-20" : "max-h-32"} overflow-y-auto text-xs whitespace-pre-wrap text-foreground`}>{place.notes}</div>}
      {onDays.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {onDays.map((d) => (
            <span key={d.id} className="rounded bg-muted px-1.5 py-0.5 text-[0.6875rem] font-medium text-foreground">
              {d.name}
            </span>
          ))}
        </div>
      )}
      <a className="inline-flex items-center gap-1 text-xs text-link underline underline-offset-2" href={mapsUrl} target="_blank" rel="noreferrer">
        <GoogleMapsLogo className="size-3.5 shrink-0" />
        {t("Open in Google Maps")}
      </a>
    </div>
  )
}
