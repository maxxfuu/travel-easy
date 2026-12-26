import { Fragment, useCallback, useEffect, useMemo, useRef } from "react"
import {
  AdvancedMarker,
  InfoWindow,
  Map,
  Polygon,
  Polyline,
  useAdvancedMarkerRef,
  useMap,
} from "@vis.gl/react-google-maps"
import { PlacePopupContent } from "@/components/map-shared"
import type { FoundSpot } from "@/lib/sky"
import { PIN_RED, ROUTE_BLUE, pinMarkup, type PinOptions } from "@/lib/pins"
import { GOOGLE_MAPS_MAP_ID } from "@/lib/google"
import { sidebarRoom } from "@/lib/sidebar-width"
import { boundsOf, type Region } from "@/lib/stay"
import type { Candidate, Category, Day, Place } from "@/lib/types"
import { usePinCards } from "@/hooks/use-pin-cards"
import { useDark } from "@/lib/look"
import { useCardReady } from "@/lib/spot-ready"
import { cardInset, chatInset } from "@/lib/map-view"

const MAX_FIT_ZOOM = 15
const FOCUS_ZOOM = 15

function Pin(opts: PinOptions) {
  // pinMarkup only interpolates numbers and fixed colours, never user text. An ID only has letters, numbers and dashes.
  return <div dangerouslySetInnerHTML={{ __html: pinMarkup(opts) }} />
}

/**
 * Until the map has drawn, Google keeps the new middle within what's allowed at the old zoom. Zoomed out to the whole
 * world, that's close to the equator, so a trip to Kyoto would open on the sea south of it. Zooming in first prevents it.
 */
function fit(map: google.maps.Map, bounds: google.maps.LatLngBounds | google.maps.LatLngBoundsLiteral, padding: google.maps.Padding) {
  if (!map.getProjection()) map.setZoom(MAX_FIT_ZOOM)
  map.fitBounds(bounds, padding)
}

/** Its own component, as what's inside the map only renders once Google's script is there: before that, SymbolPath doesn't exist. */
function DottedLine({ path, color, size, gap }: { path: { lat: number; lng: number }[]; color: string; size: number; gap: number }) {
  const icon = { path: google.maps.SymbolPath.CIRCLE, scale: size, fillColor: color, fillOpacity: 1, strokeOpacity: 0 }
  return <Polyline path={path} clickable={false} strokeOpacity={0} icons={[{ icon, offset: "0", repeat: `${gap}px` }]} />
}

/** Moves the camera in response to selection, new candidates and filter changes. */
function CameraController({
  places,
  selected,
  candidate,
  fitKey,
  sidebarComing,
  bottomInset,
}: {
  places: Place[]
  selected: { lat: number; lng: number } | null
  candidate: Candidate | null
  fitKey: string
  sidebarComing: boolean
  bottomInset: number
}) {
  const map = useMap()
  const insetRef = useRef(bottomInset)
  const placesRef = useRef(places)
  // The sidebar is about to narrow the map. Google keeps the middle in the middle, so it takes half from each side.
  const sideRef = useRef(sidebarComing ? sidebarRoom() / 2 : 0)
  useEffect(() => {
    insetRef.current = bottomInset
    placesRef.current = places
    sideRef.current = sidebarComing ? sidebarRoom() / 2 : 0
  }, [bottomInset, places, sidebarComing])

  // Centre the point in the part of the map not covered by the bottom overlay.
  const focus = useCallback(
    (lat: number, lng: number, shift = 0) => {
      if (!map) return
      const zoom = Math.max(map.getZoom() ?? 0, FOCUS_ZOOM)
      if (map.getZoom() !== zoom) map.setZoom(zoom)
      const projection = map.getProjection()
      if (!projection) {
        map.panTo({ lat, lng })
        return
      }
      const point = projection.fromLatLngToPoint({ lat, lng })
      if (!point) return
      const shifted = new google.maps.Point(point.x, point.y + (insetRef.current / 2 - shift) / 2 ** zoom)
      map.panTo(projection.fromPointToLatLng(shifted) ?? { lat, lng })
    },
    [map],
  )

  // Not the whole place: it is a new object whenever anything in the trip changes, and the map would jump back to it.
  const [lat, lng] = [selected?.lat, selected?.lng]
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) focus(lat, lng)
  }, [focus, lat, lng])

  useEffect(() => {
    if (candidate) focus(candidate.lat, candidate.lng, insetRef.current / 2 + 130)
  }, [focus, candidate])

  useEffect(() => {
    if (!map) return
    const pts = placesRef.current
    if (pts.length === 0) return
    if (pts.length === 1) {
      focus(pts[0].lat, pts[0].lng)
      return
    }
    const bounds = new google.maps.LatLngBounds()
    pts.forEach((p) => bounds.extend(p))
    fit(map, bounds, { top: 112, left: 60 + sideRef.current, right: 60 + sideRef.current, bottom: 60 + insetRef.current })
    const listener = google.maps.event.addListenerOnce(map, "idle", () => {
      if ((map.getZoom() ?? 0) > MAX_FIT_ZOOM) map.setZoom(MAX_FIT_ZOOM)
    })
    return () => listener.remove()
  }, [map, fitKey, focus])

  return null
}

/** Frames the suggested area whenever a different one is chosen, or all of them. */
function RegionCamera({ regions, bottomInset }: { regions: Region[]; bottomInset: number }) {
  const map = useMap()
  useEffect(() => {
    if (!map) return
    fit(map, boundsOf(regions.flatMap((r) => r.outline)), { top: 84, left: 40, right: 40, bottom: 30 + bottomInset })
  }, [map, regions, bottomInset])
  return null
}

function SelectedMarker({
  place,
  label,
  category,
  days,
  photo,
  onClose,
}: {
  place: Place
  label?: number
  category?: Category
  days: Day[]
  photo: boolean
  onClose: () => void
}) {
  const [ref, marker] = useAdvancedMarkerRef()
  return (
    <>
      <AdvancedMarker ref={ref} position={place} title={place.name} onClick={onClose} zIndex={1000}>
        <Pin selected label={label} placeId={place.id} />
      </AdvancedMarker>
      {marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} headerDisabled>
          <PlacePopupContent place={place} category={category} days={days} photo={photo} />
        </InfoWindow>
      )}
    </>
  )
}

/** Shows where Sky's spots are: the city first, then all of them. The box for writing covers the bottom. */
function SpotCamera({ focus }: { focus: { lat: number; lng: number }[] }) {
  const map = useMap()
  useEffect(() => {
    if (!map) return
    if (focus.length === 1) {
      map.setZoom(12)
      map.panTo(focus[0])
      return
    }
    const bounds = new google.maps.LatLngBounds()
    focus.forEach((p) => bounds.extend(p))
    fit(map, bounds, { top: cardInset(map.getDiv().clientHeight), left: 60, right: 60, bottom: chatInset(map.getDiv().clientHeight) })
  }, [map, focus])
  return null
}

type SpotMarkerProps = {
  spot: FoundSpot
  open: boolean
  /** Whether its card shows, which it also does while the mouse is on it. */
  shown: boolean
  /** Red, for a place that's on the map anyway. */
  clicked?: boolean
  onClick: () => void
  onEnter?: () => void
  onLeave?: () => void
  /** Someone started using the card. */
  onUse?: () => void
  onClose: () => void
  children: React.ReactNode
}

function SpotMarker({ spot, open, shown, clicked, onClick, onEnter, onLeave, onUse, onClose, children }: SpotMarkerProps) {
  const ready = useCardReady(spot, shown)
  const [ref, marker] = useAdvancedMarkerRef()
  const map = useMap()
  // The card opens above the pin, and the pin has to be above the answer.
  useEffect(() => {
    if (!map || !open) return
    const at = { lat: spot.lat, lng: spot.lng }
    const height = map.getDiv().clientHeight
    const zoom = Math.max(map.getZoom() ?? 0, 14)
    if (map.getZoom() !== zoom) map.setZoom(zoom)
    const projection = map.getProjection()
    const point = projection?.fromLatLngToPoint(at)
    if (projection && point) map.panTo(projection.fromPointToLatLng(new google.maps.Point(point.x, point.y + (chatInset(height) - height / 2) / 2 ** zoom)) ?? at)
    else map.panTo(at)
  }, [map, open, spot.lat, spot.lng])
  return (
    <>
      <AdvancedMarker ref={ref} position={{ lat: spot.lat, lng: spot.lng }} title={spot.name} onClick={onClick} onMouseEnter={onEnter} onMouseLeave={onLeave} zIndex={shown ? 1000 : 500}>
        <Pin spot={!clicked} selected={open} />
      </AdvancedMarker>
      {shown && ready && marker && (
        <InfoWindow anchor={marker} onCloseClick={onClose} headerDisabled disableAutoPan shouldFocus={false} maxWidth={840} zIndex={open ? 1 : 2}>
          <div onPointerDown={onUse}>{children}</div>
        </InfoWindow>
      )}
    </>
  )
}

/** Same behaviour as TravelMap, drawn on Google Maps. */
export function GoogleTravelMap({
  places,
  categories,
  days,
  stopNumbers,
  route,
  selectedId,
  candidate,
  fitKey,
  sidebarComing,
  bottomInset = 0,
  region,
  regions,
  isWide,
  onSelectRegion,
  stayId,
  onSelectStay,
  onSelect,
  spots,
  spot,
  spotFocus,
  onSelectSpot,
  spotCard,
  clicked,
  onClickPlace,
}: {
  places: Place[]
  categories: Category[]
  days: Day[]
  stopNumbers?: globalThis.Map<string, number>
  route?: Place[]
  selectedId: string | null
  candidate: Candidate | null
  fitKey: string
  /** The sidebar is still closed, but opens in a moment. */
  sidebarComing: boolean
  bottomInset?: number
  /** Suggested area to stay, highlighted with its places to stay. */
  region: Region | null
  /** All suggested areas, and whether to show them together. */
  regions: Region[]
  isWide: boolean
  onSelectRegion: (id: string) => void
  stayId: string | null
  onSelectStay: (id: string) => void
  onSelect: (id: string | null) => void
  /** What Sky found, and which one is open. */
  spots: FoundSpot[]
  spot: FoundSpot | null
  /** What the map should show after Sky answered. */
  spotFocus: { lat: number; lng: number }[] | null
  onSelectSpot: (id: string) => void
  /** What the open spot's card says. */
  spotCard: (spot: FoundSpot) => React.ReactNode
  /** One of Google's own places that was clicked. Its card is the same. */
  clicked: FoundSpot | null
  onClickPlace: (googlePlaceId: string) => void
}) {
  const categoryOf = useMemo(() => {
    const m = new globalThis.Map(categories.map((c) => [c.id, c]))
    return (p: Place) => m.get(p.categoryId)
  }, [categories])
  const selected = places.find((p) => p.id === selectedId) ?? null
  const cards = usePinCards({ ids: spots.map((s) => s.id), openId: spot?.id ?? null, onOpen: onSelectSpot, onClose: () => onSelect(null) })
  const dark = useDark()
  const framed = useMemo(() => (isWide ? regions : region ? [region] : []), [isWide, regions, region])
  const stay = region?.stays.find((s) => s.id === stayId) ?? null
  const path = useMemo(() => (route ?? []).map((p) => ({ lat: p.lat, lng: p.lng })), [route])

  return (
    <Map
      mapId={GOOGLE_MAPS_MAP_ID}
      colorScheme={dark ? "DARK" : "LIGHT"}
      defaultCenter={{ lat: 20, lng: 0 }}
      defaultZoom={2}
      gestureHandling="greedy"
      disableDefaultUI
      // Keep the map within the world so no grey shows past the poles or when zoomed out.
      restriction={{ latLngBounds: { north: 85, south: -85, west: -180, east: 180 }, strictBounds: true }}
      onClick={(e) => {
        const { placeId } = e.detail
        cards.reset()
        if (!placeId) return onSelect(null)
        // Ours opens instead of Google's own card.
        e.stop()
        onClickPlace(placeId)
      }}
      className="size-full"
    >
      <CameraController
        places={places}
        selected={selected ?? stay}
        candidate={candidate}
        fitKey={fitKey}
        sidebarComing={sidebarComing}
        bottomInset={bottomInset}
      />

      {region && (
        <>
          <RegionCamera regions={framed} bottomInset={bottomInset} />
          <Polygon paths={region.outline} clickable={false} strokeOpacity={0} fillColor={PIN_RED} fillOpacity={0.14} />
          <DottedLine path={region.outline} color={PIN_RED} size={2} gap={8} />
          {regions.map((r) => r.id !== region.id && (
            <Fragment key={r.id}>
              <Polygon paths={r.outline} onClick={() => onSelectRegion(r.id)} strokeOpacity={0} fillColor={PIN_RED} fillOpacity={0.07} />
              <DottedLine path={r.outline} color={PIN_RED} size={1.5} gap={8} />
            </Fragment>
          ))}
          {region.stays.map((s, i) => (
            <AdvancedMarker key={s.id} position={{ lat: s.lat, lng: s.lng }} title={s.name} onClick={() => onSelectStay(s.id)} zIndex={s.id === stayId ? 1000 : 0}>
              <Pin stay selected={s.id === stayId} label={i + 1} />
            </AdvancedMarker>
          ))}
        </>
      )}

      {path.length > 1 && (
        <>
          <Polyline path={path} strokeColor="#ffffff" strokeOpacity={0.9} strokeWeight={7} />
          <DottedLine path={path} color={ROUTE_BLUE} size={2.5} gap={10} />
        </>
      )}

      {places
        .filter((p) => p.id !== selectedId)
        .map((p) => (
          <AdvancedMarker key={p.id} position={p} onClick={() => onSelect(p.id)} title={p.name}>
            <Pin label={stopNumbers?.get(p.id)} placeId={p.id} />
          </AdvancedMarker>
        ))}

      {selected && (
        <SelectedMarker
          key={selected.id}
          place={selected}
          label={stopNumbers?.get(selected.id)}
          category={categoryOf(selected)}
          days={days}
          photo={bottomInset === 0}
          onClose={() => onSelect(null)}
        />
      )}

      {spotFocus && <SpotCamera focus={spotFocus} />}
      {spots.map((s) => (
        <SpotMarker
          key={s.id}
          spot={s}
          open={s === spot}
          shown={s.id === cards.shownId}
          onClick={() => cards.click(s.id)}
          onEnter={() => cards.enter(s.id)}
          onLeave={cards.leave}
          onUse={() => cards.use(s.id)}
          onClose={() => onSelect(null)}
        >
          {spotCard(s)}
        </SpotMarker>
      ))}

      {clicked && (
        <SpotMarker key={clicked.id} spot={clicked} open shown clicked onClick={() => onSelect(null)} onClose={() => onSelect(null)}>
          {spotCard(clicked)}
        </SpotMarker>
      )}

      {candidate && (
        <AdvancedMarker position={candidate} zIndex={2000}>
          <Pin pending />
        </AdvancedMarker>
      )}
    </Map>
  )
}

