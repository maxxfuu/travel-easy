import type { StyleSpecification } from "maplibre-gl"
import { getLang } from "./i18n"

// OpenFreeMap's colourful "liberty" style (free, no API key), recoloured to read like Google Maps.
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty"

export const MAP_COLORS = {
  land: "#e4efd9",
  park: "#c2e3ac",
  wood: "#b4dc9c",
  water: "#7fb3f5",
  waterLine: "#7fb3f5",
} as const

const PAINT_OVERRIDES: Record<string, Record<string, unknown>> = {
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

let cached: Promise<StyleSpecification | string> | null = null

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
export function loadMapStyle(): Promise<StyleSpecification | string> {
  cached ??= fetch(STYLE_URL)
    .then((r) => {
      if (!r.ok) throw new Error(`Style ${r.status}`)
      return r.json() as Promise<StyleSpecification>
    })
    .then((style) => ({
      ...style,
      layers: style.layers.map((layer) => {
        const override = PAINT_OVERRIDES[layer.id]
        if (!override) return layer
        return { ...layer, paint: { ...("paint" in layer ? layer.paint : {}), ...override } } as typeof layer
      }),
    }))
    .catch(() => {
      cached = null
      return STYLE_URL
    })
  return cached
}
