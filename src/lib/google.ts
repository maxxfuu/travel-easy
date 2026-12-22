/**
 * Google Maps Platform settings, read from .env.local (never committed):
 *   VITE_GOOGLE_MAPS_API_KEY=...   (needs Maps JavaScript API + Places API (New))
 *   VITE_GOOGLE_MAPS_MAP_ID=...    (optional; Google's demo map ID is used otherwise)
 * Without a key the app falls back to OpenStreetMap search and the OpenFreeMap basemap.
 */
export const GOOGLE_MAPS_API_KEY: string = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? ""
export const GOOGLE_MAPS_MAP_ID: string = import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || "DEMO_MAP_ID"
export const useGoogle = GOOGLE_MAPS_API_KEY.length > 0
