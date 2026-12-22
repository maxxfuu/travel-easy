import { useState } from "react"
import { setDisplay, useData } from "./library"

/** Saved with the itinerary, which keeps the folded ones. Anything else is only remembered in this browser, by what's open. */
const SAVED: Record<string, "collapsedCategories" | "collapsedDays" | undefined> = {
  "travel-easy:open-categories": "collapsedCategories",
  "travel-easy:open-days": "collapsedDays",
}

function loadOpen(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id])

/** Which sidebar sections are collapsed: all of them, until opened. Ids that no longer exist are dropped on save. */
export function useCollapsed(key: string, sections: { id: string }[]) {
  const field = SAVED[key]
  const display = useData()?.trip.display
  const [open, setOpen] = useState(() => (field ? [] : loadOpen(key)))
  const existing = (ids: string[]) => ids.filter((x) => sections.some((s) => s.id === x))
  if (field) {
    const collapsed = display?.[field] ?? []
    return { collapsed, toggle: (id: string) => setDisplay({ [field]: existing(flip(collapsed, id)) }) }
  }
  const toggle = (id: string) => {
    const next = flip(open, id)
    setOpen(next)
    try {
      localStorage.setItem(key, JSON.stringify(existing(next)))
    } catch {
      // Full: it stays open until the page is closed.
    }
  }
  return { collapsed: sections.map((s) => s.id).filter((id) => !open.includes(id)), toggle }
}

/** Styles for a section title that collapses its section. */
export const COLLAPSE_TITLE = "cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-foreground"
