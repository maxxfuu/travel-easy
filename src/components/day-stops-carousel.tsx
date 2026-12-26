import { MapCarousel, PhotoCard } from "@/components/map-carousel"
import { YelpLink } from "@/components/yelp-link"
import { useSignatureDish } from "@/lib/dishes"
import { distanceKm, formatDayDate, formatDistance } from "@/lib/geo"
import { isFoodCategory } from "@/lib/meals"
import { PlaceRating } from "@/components/place-rating"
import { usePlaceInfo } from "@/lib/place-info"
import type { Category, Day, Place } from "@/lib/types"
import { count, t, tr } from "@/lib/i18n"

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
  const index = stops.findIndex((p) => p.id === selectedId)
  const go = (delta: number) => {
    const next = index < 0 ? (delta > 0 ? 0 : stops.length - 1) : index + delta
    if (next >= 0 && next < stops.length) onSelect(stops[next].id)
  }

  return (
    <MapCarousel
      title={day.name}
      date={day.date && formatDayDate(day.date)}
      status={index < 0 ? count(stops.length, "stop") : t("Stop {i} of {n}", { i: index + 1, n: stops.length })}
      activeIndex={index}
      previous={{ label: t("Previous Stop"), onClick: index === 0 ? undefined : () => go(-1) }}
      next={{
        label: t(index < 0 ? "Start the day" : "Next Stop"),
        text: index < 0 ? t("Start") : undefined,
        onClick: index === stops.length - 1 ? undefined : () => go(1),
      }}
      onArrow={go}
    >
      {stops.map((p, i) => (
        <StopCard
          key={p.id}
          place={p}
          index={i}
          active={i === index}
          category={categories.find((c) => c.id === p.categoryId)}
          leg={i > 0 ? formatDistance(distanceKm(stops[i - 1], p)) : null}
          onClick={() => onSelect(p.id)}
        />
      ))}
    </MapCarousel>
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

  return (
    <PhotoCard
      index={index}
      active={active}
      at={place}
      loading={loading}
      photo={dishPhoto ? { ...dishPhoto, alt: dish ? tr(dish.name) : undefined, label: t("Example photo") } : info?.image ? { image: info.image, credit: info.credit } : null}
      badge={index + 1}
      corner={leg && `+${leg}`}
      title={place.name}
      // One that isn't known yet is looked up once the card is picked, not for the whole day.
      rating={<PlaceRating googlePlaceId={place.googlePlaceId} wanted={active} />}
      meta={info?.tagline ?? category?.name}
      metaColor={category?.color}
      highlight={
        dish && (
          <span className="line-clamp-2 text-xs" title={`${tr(dish.name)}, ${dish.reason()}`}>
            <span className="font-medium">{t("Try: {dish}", { dish: tr(dish.name) })}</span>
            <span className="text-muted-foreground"> · {dish.reason()}</span>
          </span>
        )
      }
      description={
        loading && !place.notes ? (
          <span className="text-muted-foreground">{t("Loading details…")}</span>
        ) : (
          (place.notes ?? info?.description ?? place.address)
        )
      }
      overlay={info?.yelpUrl && <YelpLink href={info.yelpUrl} name={place.name} className="absolute top-24 left-2" />}
      onClick={onClick}
    />
  )
}
