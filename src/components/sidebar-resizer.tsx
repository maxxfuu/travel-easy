import { useRef, useState } from "react"
import { clampWidth, DEFAULT_WIDTH, loadSidebarWidth, maxWidth, MIN_WIDTH, saveSidebarWidth } from "@/lib/sidebar-width"
import { t } from "@/lib/i18n"

/**
 * Drag handle on the sidebar's right edge; double-click resets it, arrow keys nudge it.
 * Writes the width straight to the CSS variable so dragging doesn't re-render the map.
 */
export function SidebarResizer() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(loadSidebarWidth)
  const drag = useRef<{ startX: number; startWidth: number; width: number } | null>(null)
  const wrapper = () => ref.current?.closest<HTMLElement>("[data-slot=sidebar-wrapper]")

  const apply = (w: number) => wrapper()?.style.setProperty("--sidebar-width", `${w}px`)
  const commit = (w: number) => {
    apply(w)
    setWidth(w)
    saveSidebarWidth(w)
  }
  const finish = () => {
    if (!drag.current) return
    commit(drag.current.width)
    drag.current = null
    wrapper()?.removeAttribute("data-resizing")
  }

  // All of it is inside the sidebar: what sticks out over the map, the browser sometimes fills with the sidebar's color.
  return (
    <div
      ref={ref}
      role="separator"
      aria-orientation="vertical"
      aria-label={t("Resize sidebar")}
      aria-valuemin={MIN_WIDTH}
      aria-valuemax={maxWidth()}
      aria-valuenow={width}
      tabIndex={0}
      title={t("Drag to resize, double-click to reset")}
      className="absolute inset-y-0 right-0 z-20 hidden w-2 cursor-col-resize touch-none outline-none group-data-[state=collapsed]:hidden after:absolute after:inset-y-0 after:right-0 after:w-0.5 after:transition-colors hover:after:bg-foreground/30 focus-visible:after:bg-ring active:after:bg-foreground/50 md:block"
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.preventDefault() // no text selection while dragging
        e.currentTarget.setPointerCapture(e.pointerId)
        // The window may have shrunk since the width was saved.
        const startWidth = clampWidth(width)
        drag.current = { startX: e.clientX, startWidth, width: startWidth }
        wrapper()?.setAttribute("data-resizing", "")
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        drag.current.width = clampWidth(drag.current.startWidth + e.clientX - drag.current.startX)
        apply(drag.current.width)
      }}
      onPointerUp={finish}
      onLostPointerCapture={finish}
      onDoubleClick={() => commit(DEFAULT_WIDTH)}
      onKeyDown={(e) => {
        const delta = e.key === "ArrowRight" ? 16 : e.key === "ArrowLeft" ? -16 : 0
        if (!delta) return
        e.preventDefault()
        commit(clampWidth(width + delta))
      }}
    />
  )
}
