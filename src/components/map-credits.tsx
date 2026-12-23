import { useEffect, useRef, useState } from "react"
import L from "leaflet"
import { InfoIcon } from "lucide-react"
import { useMap } from "react-leaflet"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

const SHOWN_MS = 5000
const SOURCES = [
  ["OpenFreeMap", "https://openfreemap.org"],
  ["© OpenMapTiles", "https://www.openmaptiles.org"],
  ["© OpenStreetMap", "https://www.openstreetmap.org/copyright"],
]

/**
 * Who made the map. Its data is free as long as they're credited, and OpenStreetMap lets the credit fold away
 * after five seconds or once the map is used, if a press brings it back.
 */
export function MapCredits() {
  const map = useMap()
  const ref = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(true)
  useEffect(() => {
    // Pressing it isn't pressing the map.
    L.DomEvent.disableClickPropagation(ref.current!)
    const close = () => setOpen(false)
    const timer = setTimeout(close, SHOWN_MS)
    map.on("mousedown dragstart", close)
    return () => {
      clearTimeout(timer)
      map.off("mousedown dragstart", close)
    }
  }, [map])
  return (
    <div
      ref={ref}
      className={cn(
        "absolute right-1.5 bottom-1.5 z-1000 flex cursor-default items-center rounded-full text-[0.6875rem] text-muted-foreground transition-colors duration-150",
        // In a narrow window the names would run under the chat button.
        open && "bg-background/85 shadow-xs max-lg:bottom-12",
      )}
    >
      {open && (
        <span className="flex gap-1.5 pl-2.5 whitespace-nowrap">
          {SOURCES.map(([name, url]) => (
            <a key={name} href={url} target="_blank" rel="noreferrer" style={{ color: "inherit" }} className="hover:underline">
              {name}
            </a>
          ))}
        </span>
      )}
      <button
        type="button"
        aria-label={t("Map data")}
        title={t("Map data")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-6 cursor-pointer place-items-center rounded-full opacity-60 outline-none transition-opacity duration-150 hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <InfoIcon className="size-3.5" />
      </button>
    </div>
  )
}
