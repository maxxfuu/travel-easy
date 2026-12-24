import { useState } from "react"
import { MapPinIcon } from "lucide-react"
import { PhotoCredit } from "@/components/candidate-photo"
import { YelpLink } from "@/components/yelp-link"
import { useSignatureDish } from "@/lib/dishes"
import { referrerFor } from "@/lib/google-photos"
import { mapPreviewTile, usePlaceInfo } from "@/lib/place-info"
import type { Place } from "@/lib/types"
import { t, tr } from "@/lib/i18n"

/**
 * The photo at the top of a pin's card. Its height never changes, so the card doesn't jump when the photo arrives.
 * Food places without a photo show an example of what to order; anything else shows the map around it.
 */
export function PopupPhoto({ place, isFood }: { place: Place; isFood: boolean }) {
  const info = usePlaceInfo(place, { restaurant: isFood })
  const dish = useSignatureDish(place, isFood)
  const [broken, setBroken] = useState<string[]>([])

  const own = info?.image && !broken.includes(info.image) ? { image: info.image, credit: info.credit, alt: place.name } : null
  const example = dish?.photo && !broken.includes(dish.photo.image) ? { ...dish.photo, alt: tr(dish.name) } : null
  const photo = own ?? example
  const loading = info === undefined || (!own && dish === undefined)

  return (
    <div data-popup-photo className="relative mb-2 h-36 overflow-hidden rounded-lg bg-muted">
      {loading ? (
        <div className="size-full animate-pulse bg-foreground/5 motion-reduce:animate-none" />
      ) : photo ? (
        <>
          <img
            key={photo.image}
            src={photo.image}
            alt={photo.alt}
            referrerPolicy={referrerFor(photo.image)}
            onError={() => setBroken((b) => [...b, photo.image])}
            className="size-full object-cover transition-opacity duration-200 ease-out starting:opacity-0"
          />
          {photo === example && (
            <span className="absolute top-2 left-2 rounded-full bg-black/65 px-2 py-0.5 text-[0.6875rem] font-medium text-white">
              {t("Example: {dish}", { dish: tr(dish!.name) })}
            </span>
          )}
          {photo.credit && <PhotoCredit credit={photo.credit} />}
          {photo === own && info?.yelpUrl && <YelpLink href={info.yelpUrl} name={place.name} className="absolute bottom-2 left-2 text-black!" />}
        </>
      ) : (
        <>
          <img src={mapPreviewTile(place.lat, place.lng)} alt="" className="size-full scale-150 object-cover" />
          <MapPinIcon className="absolute top-1/2 left-1/2 size-7 -translate-x-1/2 -translate-y-full fill-[#ea4335] text-[#b31412]" />
        </>
      )}
    </div>
  )
}
