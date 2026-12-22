import { useEffect, useRef } from "react"
import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar"

/** Brings the sidebar back. The button that puts it away is inside it, next to the tabs. */
export function MapSidebarTrigger({ arriving, first }: { /** The sidebar is about to open by itself. */ arriving: boolean; first: boolean }) {
  const { open, isMobile, setOpenMobile } = useSidebar()
  // In a narrow window the sidebar lies over the map, and is opened separately.
  const due = useRef(first)
  useEffect(() => {
    if (arriving || !due.current) return
    due.current = false
    if (window.innerWidth < 768) setOpenMobile(true)
  }, [arriving, setOpenMobile])
  if ((open || arriving) && !isMobile) return null
  return (
    <SidebarTrigger
      data-on-map
      className="pointer-events-auto absolute size-12 rounded-xl border border-border bg-background shadow-md transition-[opacity,background-color,scale] duration-200 ease-out starting:opacity-0 max-sm:w-10"
      onClick={focusOther}
    />
  )
}

/** The pressed button goes away with the switch, so someone using the keyboard carries on from the other one. */
export function focusOther(e: React.MouseEvent<HTMLElement>) {
  if (e.detail !== 0) return
  const other = e.currentTarget.hasAttribute("data-on-map") ? "[data-slot=sidebar] [data-slot=sidebar-trigger]" : "[data-on-map]"
  setTimeout(() => document.querySelector<HTMLElement>(other)?.focus({ preventScroll: true }), 50)
}
