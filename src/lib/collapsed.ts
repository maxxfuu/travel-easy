import { useState } from "react"

export function loadCollapsed(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "[]")
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

/** Which sidebar sections are collapsed, remembered under `key`. Ids that no longer exist are dropped on save. */
export function useCollapsed(key: string, sections: { id: string }[]) {
  const [collapsed, setCollapsed] = useState(() => loadCollapsed(key))
  const toggle = (id: string) => {
    const next = collapsed.includes(id) ? collapsed.filter((x) => x !== id) : [...collapsed, id]
    setCollapsed(next)
    localStorage.setItem(key, JSON.stringify(next.filter((x) => sections.some((s) => s.id === x))))
  }
  return { collapsed, toggle }
}

/** Styles for a section title that collapses its section. */
export const COLLAPSE_TITLE = "cursor-pointer hover:bg-sidebar-accent hover:text-sidebar-foreground"
