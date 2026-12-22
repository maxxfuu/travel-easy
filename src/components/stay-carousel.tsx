import { useEffect, useRef, useState } from "react"
import { CheckIcon, ExternalLinkIcon, HouseIcon, PlusIcon } from "lucide-react"
import { MapCarousel, PHOTO_CHIP, PhotoCard } from "@/components/map-carousel"
import type { StayState } from "@/hooks/use-stay"
import { distanceKm, formatDayDate, formatDistance } from "@/lib/geo"
import { ROUTE_BLUE } from "@/lib/pins"
import { usePlaceInfo } from "@/lib/place-info"
import { airbnbUrl, hotelsUrl, type Region, type Stay } from "@/lib/stay"
import type { Candidate, Category, Place } from "@/lib/types"
import { cn } from "@/lib/utils"

const CHIP_BUTTON = cn(
  PHOTO_CHIP,
  "flex items-center gap-1 transition-[background-color,scale] duration-150 hover:bg-black/80 active:scale-[0.97] motion-reduce:active:scale-100 [&_svg]:size-3",
)

/** Places to stay in the chosen area, on the same cards as a day's stops. */
export function StayCarousel({
  region,
  stay,
  places,
  category,
  onSave,
}: {
  region: Region
  stay: StayState
  places: Place[]
  /** The category that saved stays go in. */
  category?: Category
  onSave: (stay: Candidate) => void
}) {
  const { selectStay, selectRegion } = stay
  const regions = stay.regions ?? []
  const at = regions.indexOf(region)
  const index = region.stays.findIndex((s) => s.id === stay.stayId)
  const goStay = (delta: number) => {
    const next = region.stays[index < 0 ? (delta > 0 ? 0 : region.stays.length - 1) : index + delta]
    if (next) selectStay(next.id)
  }
  const regionStep = (delta: number) => {
    const next = regions[at + delta]
    return next && (() => selectRegion(next.id))
  }

  return (
    <MapCarousel
      // Each area starts from its first card.
      key={region.id}
      title={region.name}
      date={region.checkIn && region.checkOut ? `${formatDayDate(region.checkIn)} – ${formatDayDate(region.checkOut)}` : undefined}
      status={`Area ${at + 1} of ${regions.length}`}
      activeIndex={index}
      previous={{ label: "Previous area", onClick: regionStep(-1) }}
      next={{ label: "Next area", onClick: regionStep(1) }}
      onArrow={goStay}
    >
      <HomesCard region={region} />
      {region.stays.map((s, i) => (
        <StayCard
          key={s.id}
          stay={s}
          index={i}
          region={region}
          category={category}
          active={i === index}
          saved={places.some((p) => p.name === s.name && distanceKm(p, s) < 0.1)}
          onSelect={() => selectStay(s.id)}
          onSave={() => onSave({ name: s.name, address: s.address, lat: s.lat, lng: s.lng, website: s.website })}
        />
      ))}
    </MapCarousel>
  )
}

/** Airbnb's listings can't be shown here, so this card opens them, behind a photo of the area. */
function HomesCard({ region }: { region: Region }) {
  const info = usePlaceInfo({ name: region.name, address: region.city, lat: region.lat, lng: region.lng })
  return (
    <PhotoCard
      index={-1}
      at={region}
      loading={info === undefined}
      photo={info?.image ? { image: info.image, credit: info.credit } : null}
      badge={<HouseIcon className="size-3.5" />}
      badgeColor="#ff385c"
      title={`Homes in ${region.name}`}
      meta="Airbnb"
      metaColor="#ff385c"
      description={region.checkIn ? "See every home in this area for your dates." : "See every home in this area. Date your days to search for the right nights."}
      href={airbnbUrl(region)}
      overlay={
        <a href={hotelsUrl(region)} target="_blank" rel="noreferrer" className={cn(CHIP_BUTTON, "absolute top-2 right-2")}>
          Hotel prices
          <ExternalLinkIcon />
        </a>
      }
    />
  )
}

function StayCard({
  stay,
  index,
  region,
  category,
  active,
  saved,
  onSelect,
  onSave,
}: {
  stay: Stay
  index: number
  region: Region
  category?: Category
  active: boolean
  saved: boolean
  onSelect: () => void
  onSave: () => void
}) {
  // There can be a couple of dozen cards, so each looks up its photo only once it's nearly on screen.
  const ref = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: "0px 320px" })
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  const info = usePlaceInfo(stay, { enabled: near, nearby: true })

  return (
    <div ref={ref} className="flex shrink-0">
      <PhotoCard
        index={index}
        active={active}
        at={stay}
        loading={info === undefined}
        photo={info?.image ? { image: info.image, credit: info.credit } : null}
        corner={info?.nearby ? "Nearby photo" : null}
        badge={index + 1}
        badgeColor={ROUTE_BLUE}
        title={stay.name}
        meta={`${stay.kind} · ${formatDistance(stay.km)} from ${region.name}`}
        metaColor={category?.color}
        description={info?.description ?? stay.address}
        onClick={onSelect}
        overlay={
          <div className="absolute top-2 right-2 flex gap-1">
            <a href={hotelsUrl(region, stay)} target="_blank" rel="noreferrer" aria-label={`Prices for ${stay.name} on Google Hotels`} className={CHIP_BUTTON}>
              Prices
              <ExternalLinkIcon />
            </a>
            <button type="button" disabled={saved} onClick={onSave} aria-label={saved ? `${stay.name} is saved` : `Save ${stay.name}`} className={CHIP_BUTTON}>
              {saved ? <CheckIcon /> : <PlusIcon />}
              {saved ? "Saved" : "Save"}
            </button>
          </div>
        }
      />
    </div>
  )
}
