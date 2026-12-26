import { useCallback, useEffect, useMemo, useRef } from "react"
import L from "leaflet"
import { setWorkerUrl } from "maplibre-gl"
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url"
import { maplibreGL } from "@maplibre/maplibre-gl-leaflet"
import { MapContainer, Marker, Polygon, Polyline, Popup, Tooltip, useMap, useMapEvents } from "react-leaflet"
import { MapCredits } from "@/components/map-credits"
import { PlacePopupContent } from "@/components/map-shared"
import type { FoundSpot } from "@/lib/sky"
import { PIN_RED, ROUTE_BLUE, pinMarkup, pinSize, type PinOptions } from "@/lib/pins"
import { usePinCards } from "@/hooks/use-pin-cards"
import { useDark } from "@/lib/look"
import { useCardReady } from "@/lib/spot-ready"
import { loadMapStyle, withLabels } from "@/lib/map-style"
import { skipMotion } from "@/lib/motion"
import { cardInset, chatInset, setMapView } from "@/lib/map-view"
import { enableSmoothWheelZoom } from "@/lib/smooth-wheel-zoom"
import { sidebarRoom } from "@/lib/sidebar-width"
import { boundsOf, type Region } from "@/lib/stay"
import type { Candidate, Category, Day, Place } from "@/lib/types"
import { useLang } from "@/lib/i18n"
import "./travel-map.css"

// MapLibre locates its worker relative to its own file, which bundling breaks — point it at Vite's bundled copy.
setWorkerUrl(maplibreWorkerUrl)

const DEFAULT_CENTER: [number, number] = [20, 0]
const DEFAULT_ZOOM = 2
const MIN_ZOOM = 2
const MAX_ZOOM = 20
/** How far below the middle a selected pin sits, so its photo card fits above it. */
const PHOTO_CARD_SHIFT = 130

function pinIcon(opts: PinOptions = {}) {
  const size = pinSize(opts)
  return L.divIcon({
    html: pinMarkup(opts),
    className: "te-pin-wrapper",
    iconSize: [size, size],
    iconAnchor: [size / 2, size - 2],
    popupAnchor: [0, -size + 6],
  })
}

// Kept, as a new one would make every pin drop in again.
const SPOT = pinIcon({ spot: true })
const OPEN_SPOT = pinIcon({ spot: true, selected: true })

let canDraw: boolean | undefined
/** The basemap needs WebGL. Without it, MapLibre fails halfway, and again when it's removed, which would take the whole page down. */
const hasWebGL = () => (canDraw ??= !!document.createElement("canvas").getContext("webgl2"))

/** Renders the vector basemap underneath Leaflet's markers. */
function Basemap() {
  const map = useMap()
  const layerRef = useRef<L.MaplibreGL | null>(null)
  const lang = useLang()
  const dark = useDark()
  /** For the map that's made only once. */
  const first = useRef(dark)
  useEffect(() => {
    let layer: L.MaplibreGL | null = null
    let cancelled = false
    // Draw in the same frame as the pins; otherwise the map trails them by one frame while zooming.
    const redraw = () => layer?.getMaplibreMap()?.redraw()
    loadMapStyle(first.current).then((style) => {
      if (cancelled || !hasWebGL()) return
      layer = maplibreGL({
        style: withLabels(style),
        // Keep loading what we zoom past, so there's always something sharp to show.
        cancelPendingTileRequestsWhileZooming: false,
      } as L.LeafletMaplibreGLOptions)
      layer.addTo(map)
      layerRef.current = layer
      map.on("zoom", redraw)
    })
    return () => {
      cancelled = true
      map.off("zoom", redraw)
      layer?.remove()
      layerRef.current = null
    }
  }, [map])
  useEffect(() => {
    // Changes the names and colors in place. A map still loading its style already has the right ones.
    let gone = false
    first.current = dark
    loadMapStyle(dark).then((style) => !gone && layerRef.current?.getMaplibreMap()?.setStyle(withLabels(style)))
    return () => {
      gone = true
    }
  }, [lang, dark])
  return null
}

/**
 * Keeps Leaflet's size in sync when the sidebar opens/closes, and stops zooming out past the
 * point where the world (256px × 2^zoom square) would no longer fill the window, leaving grey bands.
 */
function ResizeWatcher() {
  const map = useMap()
  useEffect(() => {
    const el = map.getContainer()
    let left = el.getBoundingClientRect().left
    // A flight dips below the smallest zoom on its way, and correcting that would cancel it, so wait until it lands.
    let zooming = false
    const limitZoom = () => {
      if (zooming) return
      const { y } = map.getSize()
      // The world wraps horizontally, so only the height needs to be filled.
      const minZoom = Math.max(MIN_ZOOM, Math.ceil(Math.log2(Math.max(y, 1) / 256)))
      map.setMinZoom(minZoom)
      if (map.getZoom() < minZoom) map.setZoom(minZoom, { animate: false })
    }
    const onZoomStart = () => {
      zooming = true
    }
    const onZoomEnd = () => {
      zooming = false
      limitZoom()
    }
    const update = () => {
      map.invalidateSize({ pan: false })
      // Hold the map still on screen while its left edge moves with the sidebar.
      const nowLeft = el.getBoundingClientRect().left
      if (nowLeft !== left) map.panBy([nowLeft - left, 0], { animate: false })
      left = nowLeft
      limitZoom()
    }
    update()
    map.on("zoomstart", onZoomStart)
    map.on("zoomend", onZoomEnd)
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => {
      ro.disconnect()
      map.off("zoomstart", onZoomStart)
      map.off("zoomend", onZoomEnd)
    }
  }, [map])
  return null
}

function SmoothWheelZoom() {
  const map = useMap()
  useEffect(() => enableSmoothWheelZoom(map), [map])
  return null
}

/** Clicking empty map clears the selection. */
function MapClickHandler({ onClick }: { onClick: () => void }) {
  useMapEvents({ click: onClick })
  return null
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
  // Let search prefer places near what's on screen.
  useEffect(() => {
    const report = () => {
      const { lat, lng } = map.getCenter()
      setMapView({ lat, lng, zoom: map.getZoom() })
    }
    report()
    map.on("moveend", report)
    return () => {
      map.off("moveend", report)
      setMapView(null)
    }
  }, [map])

  const insetRef = useRef(bottomInset)
  useEffect(() => {
    insetRef.current = bottomInset
  }, [bottomInset])

  // The sidebar is about to cover the left side, and the map holds still when it does, so aim beside it.
  const leftRef = useRef(sidebarComing ? sidebarRoom() : 0)
  useEffect(() => {
    leftRef.current = sidebarComing ? sidebarRoom() : 0
  }, [sidebarComing])

  // Fly so the point sits in the middle of the area not covered by the bottom overlay.
  const flyToPoint = useCallback(
    (lat: number, lng: number, shift = 0) => {
      const zoom = Math.max(map.getZoom(), 14)
      const center = map.unproject(map.project([lat, lng], zoom).add([-leftRef.current / 2, insetRef.current / 2 - shift]), zoom)
      map.flyTo(center, zoom, { duration: 0.8, animate: !skipMotion() })
    },
    [map],
  )

  // Not the whole place: it is a new object whenever anything in the trip changes, and the map would jump back to it.
  const [lat, lng] = [selected?.lat, selected?.lng]
  useEffect(() => {
    if (lat !== undefined && lng !== undefined) flyToPoint(lat, lng, insetRef.current === 0 ? PHOTO_CARD_SHIFT : 0)
  }, [flyToPoint, lat, lng])

  useEffect(() => {
    // The search card covers the top half, and the cards at the bottom are away.
    if (candidate) flyToPoint(candidate.lat, candidate.lng, insetRef.current / 2 + PHOTO_CARD_SHIFT)
  }, [flyToPoint, candidate])

  // Fit to the visible pins whenever the filter / focused day changes (and on first load).
  const placesRef = useRef(places)
  useEffect(() => {
    placesRef.current = places
  }, [places])
  useEffect(() => {
    const pts = placesRef.current
    if (pts.length === 0) return
    if (pts.length === 1) {
      flyToPoint(pts[0].lat, pts[0].lng)
      return
    }
    map.flyToBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), {
      paddingTopLeft: [60 + leftRef.current, 112],
      paddingBottomRight: [60, 60 + insetRef.current],
      maxZoom: 15,
      duration: 0.8,
      animate: !skipMotion(),
    })
  }, [map, fitKey, flyToPoint])

  return null
}

/** Frames the suggested area whenever a different one is chosen, or all of them. */
function RegionCamera({ regions, bottomInset }: { regions: Region[]; bottomInset: number }) {
  const map = useMap()
  useEffect(() => {
    const { north, south, east, west } = boundsOf(regions.flatMap((r) => r.outline))
    map.flyToBounds([[south, west], [north, east]], {
      paddingTopLeft: [40, 84],
      paddingBottomRight: [40, 30 + bottomInset],
      duration: 0.8,
      animate: !skipMotion(),
    })
  }, [map, regions, bottomInset])
  return null
}

/** Shows where Sky's spots are: the city first, then all of them. The box for writing covers the bottom. */
function SpotCamera({ focus }: { focus: { lat: number; lng: number }[] }) {
  const map = useMap()
  useEffect(() => {
    map.flyToBounds(L.latLngBounds(focus.map((p) => [p.lat, p.lng])), {
      paddingTopLeft: [60, cardInset(map.getSize().y)],
      paddingBottomRight: [60, chatInset(map.getSize().y)],
      maxZoom: focus.length > 1 ? 15 : 12,
      duration: 0.8,
      animate: !skipMotion(),
    })
  }, [map, focus])
  return null
}

/** Its card isn't tied to the marker, as Leaflet would then open and close it on its own with every click. */
const SPOT_CARD_OFFSET: L.PointTuple = [0, 13 - pinSize({ selected: true })]

type SpotMarkerProps = {
  spot: FoundSpot
  open: boolean
  /** Whether its card shows, which it also does while the mouse is on it. */
  shown: boolean
  onClick: () => void
  onEnter: () => void
  onLeave: () => void
  /** Someone started using the card. */
  onUse: () => void
  children: React.ReactNode
}

function SpotMarker({ spot, open, shown, onClick, onEnter, onLeave, onUse, children }: SpotMarkerProps) {
  const ready = useCardReady(spot, shown)
  const map = useMap()
  useEffect(() => {
    if (!open) return
    // The pin goes right above Sky's answer, which leaves the most room for its card.
    const { y } = map.getSize()
    const zoom = Math.max(map.getZoom(), 14)
    map.flyTo(map.unproject(map.project([spot.lat, spot.lng], zoom).add([0, chatInset(y) - y / 2]), zoom), zoom, { duration: 0.8, animate: !skipMotion() })
  }, [map, open, spot.lat, spot.lng])
  return (
    <>
      <Marker
        position={[spot.lat, spot.lng]}
        icon={open ? OPEN_SPOT : SPOT}
        title={spot.name}
        zIndexOffset={shown ? 1000 : 500}
        eventHandlers={{ click: onClick, mouseover: onEnter, mouseout: onLeave }}
      />
      {shown && ready && (
        <Popup position={[spot.lat, spot.lng]} offset={SPOT_CARD_OFFSET} autoPan={false} autoClose={false} closeOnClick={false} closeOnEscapeKey={false} closeButton={false} maxWidth={840}>
          <div onPointerDown={onUse}>{children}</div>
        </Popup>
      )}
    </>
  )
}

function SelectedMarker({ place, label, onClose, children }: { place: Place; label?: number; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<L.Marker>(null)
  useEffect(() => {
    ref.current?.openPopup()
  }, [place.id])
  return (
    <Marker ref={ref} position={[place.lat, place.lng]} icon={pinIcon({ selected: true, label, placeId: place.id })} zIndexOffset={1000} eventHandlers={{ click: onClose }}>
      {children}
    </Marker>
  )
}

export function TravelMap({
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
}: {
  places: Place[]
  categories: Category[]
  days: Day[]
  /** Stop numbers to print in the pins (when a day is focused). */
  stopNumbers?: Map<string, number>
  /** Ordered stops to connect with a route line. */
  route?: Place[]
  selectedId: string | null
  candidate: Candidate | null
  fitKey: string
  /** The sidebar is still closed, but opens in a moment. */
  sidebarComing: boolean
  /** Height (px) of any overlay covering the bottom of the map. */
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
}) {
  const categoryOf = useMemo(() => {
    const m = new Map(categories.map((c) => [c.id, c]))
    return (p: Place) => m.get(p.categoryId)
  }, [categories])

  const selected = places.find((p) => p.id === selectedId) ?? null
  const framed = useMemo(() => (isWide ? regions : region ? [region] : []), [isWide, regions, region])
  const stay = region?.stays.find((s) => s.id === stayId) ?? null
  const routeLine = useMemo<L.LatLngTuple[]>(() => (route ?? []).map((p) => [p.lat, p.lng]), [route])

  const cards = usePinCards({ ids: spots.map((s) => s.id), openId: spot?.id ?? null, onOpen: onSelectSpot, onClose: () => onSelect(null) })

  const popup = (p: Place) => (
    <Popup autoClose={false}>
      <PlacePopupContent place={p} category={categoryOf(p)} days={days} photo={bottomInset === 0} />
    </Popup>
  )

  return (
    <MapContainer
      center={DEFAULT_CENTER}
      zoom={DEFAULT_ZOOM}
      minZoom={MIN_ZOOM}
      maxZoom={MAX_ZOOM}
      zoomSnap={0}
      scrollWheelZoom={false}
      maxBounds={[[-85, -100000], [85, 100000]]}
      maxBoundsViscosity={1}
      zoomControl={false}
      attributionControl={false}
      worldCopyJump
      className="size-full"
    >
      <Basemap />
      <MapCredits />
      <ResizeWatcher />
      <SmoothWheelZoom />
      <MapClickHandler
        onClick={() => {
          cards.reset()
          onSelect(null)
        }}
      />
      <CameraController places={places} selected={selected ?? stay} candidate={candidate} fitKey={fitKey} sidebarComing={sidebarComing} bottomInset={bottomInset} />

      {region && (
        <>
          <RegionCamera regions={framed} bottomInset={bottomInset} />
          <Polygon
            key={region.id}
            positions={region.outline}
            interactive={false}
            pathOptions={{ color: PIN_RED, weight: 4, dashArray: "1 8", lineCap: "round", fillColor: PIN_RED, fillOpacity: 0.14 }}
          />
          {regions.map((r) => r.id !== region.id && (
            <Polygon
              key={r.id}
              positions={r.outline}
              eventHandlers={{ click: () => onSelectRegion(r.id) }}
              pathOptions={{ color: PIN_RED, weight: 2, dashArray: "1 6", lineCap: "round", opacity: 0.6, fillColor: PIN_RED, fillOpacity: 0.07 }}
            >
              <Tooltip direction="center">{r.name}</Tooltip>
            </Polygon>
          ))}
          {region.stays.map((s, i) => (
            <Marker
              key={s.id}
              position={[s.lat, s.lng]}
              icon={pinIcon({ stay: true, selected: s.id === stayId, label: i + 1 })}
              title={s.name}
              zIndexOffset={s.id === stayId ? 1000 : 0}
              eventHandlers={{ click: () => onSelectStay(s.id) }}
            />
          ))}
        </>
      )}

      {routeLine.length > 1 && (
        <>
          <Polyline positions={routeLine} pathOptions={{ color: "#fff", weight: 7, opacity: 0.9 }} />
          <Polyline
            positions={routeLine}
            pathOptions={{ color: ROUTE_BLUE, weight: 4, opacity: 0.95, dashArray: "1 8", lineCap: "round" }}
          />
        </>
      )}

      {places
        .filter((p) => p.id !== selectedId)
        .map((p) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={pinIcon({ label: stopNumbers?.get(p.id), placeId: p.id })}
            eventHandlers={{ click: () => onSelect(p.id) }}
          />
        ))}

      {selected && (
        <SelectedMarker key={selected.id} place={selected} label={stopNumbers?.get(selected.id)} onClose={() => onSelect(null)}>
          {popup(selected)}
        </SelectedMarker>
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
        >
          {spotCard(s)}
        </SpotMarker>
      ))}

      {candidate && <Marker position={[candidate.lat, candidate.lng]} icon={pinIcon({ pending: true })} zIndexOffset={2000} />}
    </MapContainer>
  )
}
