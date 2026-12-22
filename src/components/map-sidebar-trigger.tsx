import { SidebarTrigger, useSidebar } from "@/components/ui/sidebar"

/** Brings the sidebar back. The button that puts it away is inside it, next to the tabs. */
export function MapSidebarTrigger() {
  const { open, isMobile } = useSidebar()
  if (open && !isMobile) return null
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
