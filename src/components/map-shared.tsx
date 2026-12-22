import { mealLabel } from "@/lib/meals"
import type { Category, Day, Place } from "@/lib/types"

/** The details shown when a pin is selected. */
export function PlacePopupContent({ place, category, days }: { place: Place; category?: Category; days: Day[] }) {
  const onDays = days.filter((d) => d.placeIds.includes(place.id))
  const mapsUrl = place.googlePlaceId
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place.name)}&query_place_id=${place.googlePlaceId}`
    : `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`
  return (
    <div className="max-w-64 space-y-1 font-sans">
      <div className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase" style={{ color: category?.color }}>
        <span className="size-2 rounded-full" style={{ background: category?.color }} />
        {[category?.name, mealLabel(place, category)].filter(Boolean).join(" · ")}
      </div>
      <div className="text-sm font-semibold text-foreground">{place.name}</div>
      <div className="text-xs text-muted-foreground">{place.address}</div>
      {place.notes && <div className="max-h-32 overflow-y-auto text-xs whitespace-pre-wrap text-foreground">{place.notes}</div>}
      {onDays.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-0.5">
          {onDays.map((d) => (
            <span key={d.id} className="rounded bg-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground">
              {d.name}
            </span>
          ))}
        </div>
      )}
      <a className="text-xs text-[#1a73e8] underline underline-offset-2" href={mapsUrl} target="_blank" rel="noreferrer">
        Open in Google Maps
      </a>
    </div>
  )
}
