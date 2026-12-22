import { getSettings, saveSettings } from "./library"

export const DEFAULT_WIDTH = 272
export const MIN_WIDTH = 224

/** Always leaves room for the map. */
export const maxWidth = () => Math.max(MIN_WIDTH, Math.min(720, Math.round(window.innerWidth * 0.6)))
export const clampWidth = (w: number) => Math.min(maxWidth(), Math.max(MIN_WIDTH, Math.round(w)))

export function loadSidebarWidth() {
  const saved = getSettings()?.sidebarWidth
  return saved ? clampWidth(saved) : DEFAULT_WIDTH
}

export const saveSidebarWidth = (sidebarWidth: number) => saveSettings({ sidebarWidth })
