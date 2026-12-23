import type { StyleSpecification } from "maplibre-gl"
import { getLang } from "./i18n"

// OpenFreeMap's colourful "liberty" style (free, no API key), recoloured to read like Google Maps.
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"
const DARK_STYLE_URL = "https://tiles.openfreemap.org/styles/dark"

export const MAP_COLORS = {
  land: "#e4efd9",
  park: "#c2e3ac",
  wood: "#b4dc9c",
  water: "#7fb3f5",
  waterLine: "#7fb3f5",
} as const

type Paints = Record<string, Record<string, unknown>>

const PAINT_OVERRIDES: Paints = {
  background: { "background-color": MAP_COLORS.land },
  park: { "fill-color": MAP_COLORS.park, "fill-outline-color": MAP_COLORS.park },
  park_outline: { "line-color": MAP_COLORS.park },
  landcover_grass: { "fill-color": MAP_COLORS.park },
  landcover_wood: { "fill-color": MAP_COLORS.wood, "fill-opacity": 0.8 },
  // Keep built-up areas light so the green land reads through.
  landuse_residential: { "fill-color": "#eef1ea", "fill-opacity": 0.6 },
  water: { "fill-color": MAP_COLORS.water },
  waterway_river: { "line-color": MAP_COLORS.waterLine },
  waterway_other: { "line-color": MAP_COLORS.waterLine },
  waterway_tunnel: { "line-color": MAP_COLORS.waterLine },
  water_name_point_label: { "text-color": "#1a5fb4" },
  water_name_line_label: { "text-color": "#1a5fb4" },
}

/** Its dark style is nearly black: roads and water can't be told from land, and names are hard to read. */
const DARK_NAMES = { "text-color": "#a3adba", "text-halo-color": "#1d2229" }
const DARK_ROAD = { "line-color": "#39424f" }
const DARK_OVERRIDES: Paints = {
  background: { "background-color": "#1d2229" },
  landuse_residential: { "fill-color": "#222831" },
  landcover_wood: { "fill-color": "#1f3329" },
  landuse_park: { "fill-color": "#1f3329" },
  building: { "fill-color": "#262d37", "fill-outline-color": "#2d3541" },
  water: { "fill-color": "#16324c" },
  waterway: { "line-color": "#16324c" },
  water_name: { "text-color": "#7fa9d1", "text-halo-color": "#16324c" },
  road_area_pier: { "fill-color": "#1d2229" },
  road_pier: { "line-color": "#1d2229" },
  highway_path: { "line-color": "#2d3541" },
  highway_minor: { "line-color": "#2f3743" },
  highway_major_casing: { "line-color": "#252c36" },
  highway_major_inner: DARK_ROAD,
  highway_major_subtle: DARK_ROAD,
  highway_motorway_casing: { "line-color": "#252c36" },
  highway_motorway_inner: { "line-color": "#4b586a" },
  highway_motorway_subtle: { "line-color": "#4b586a" },
  railway: { "line-color": "#434c59" },
  railway_dashline: { "line-color": "#1d2229" },
  highway_name_other: DARK_NAMES,
  highway_name_motorway: { "text-color": "#a3adba" },
  ...Object.fromEntries(["other", "suburb", "village", "town", "city", "city_large", "state", "country_other", "country_minor", "country_major"].map((place) => [`place_${place}`, DARK_NAMES])),
}

const cached = new Map<string, Promise<StyleSpecification | string>>()

/** Names places in Chinese or Spanish where the map data has it; other names stay as the style writes them. */
export function withLabels(style: StyleSpecification | string): StyleSpecification | string {
  const lang = getLang()
  if (lang === "en" || typeof style === "string") return style
  const names = lang === "zh" ? ["name:zh-Hans", "name:zh"] : ["name:es"]
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const text = layer.type === "symbol" && layer.layout?.["text-field"]
      if (!text || !JSON.stringify(text).includes('"name')) return layer
      return { ...layer, layout: { ...layer.layout, "text-field": ["coalesce", ...names.map((n) => ["get", n] as ["get", string]), text] } } as typeof layer
    }),
  }
}

/** Resolves to the recoloured style; falls back to the stock style URL if the fetch fails. */
export function loadMapStyle(dark = false): Promise<StyleSpecification | string> {
  const url = dark ? DARK_STYLE_URL : STYLE_URL
  const overrides = dark ? DARK_OVERRIDES : PAINT_OVERRIDES
  const ready = cached.get(url)
  if (ready) return ready
  const loading = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`Style ${r.status}`)
      return r.json() as Promise<StyleSpecification>
    })
    .then((style) => ({
      ...style,
      layers: style.layers.map((layer) => {
        const override = overrides[layer.id]
        if (!override) return layer
        return { ...layer, paint: { ...("paint" in layer ? layer.paint : {}), ...override } } as typeof layer
      }),
    }))
    .catch(() => {
      cached.delete(url)
      return url
    })
  cached.set(url, loading)
  return loading
}
