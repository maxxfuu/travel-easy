import { GeoapifyCredit } from "@/components/geoapify-credit"
import { useGeoapify } from "@/lib/geoapify"
import { BedDoubleIcon, Loader2Icon, SparklesIcon } from "lucide-react"
import { CollapseChevron, CollapsibleContent } from "@/components/collapsible-section"
import { FilterChip, FilterChips } from "@/components/filter-chip"
import { Button } from "@/components/ui/button"
import { SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from "@/components/ui/sidebar"
import type { StayState } from "@/hooks/use-stay"
import { COLLAPSE_TITLE, useCollapsed } from "@/lib/collapsed"
import { formatDayDate } from "@/lib/geo"
import { destinationsOf, type Region } from "@/lib/stay"
import type { Place } from "@/lib/types"
import { cn } from "@/lib/utils"

const COLLAPSED_KEY = "travel-easy:collapsed-stays"

/** Areas grouped by the city they're in, in trip order. */
function citiesOf(regions: Region[] | null) {
  const cities: { id: string; name: string; regions: Region[] }[] = []
  for (const r of regions ?? []) {
    const city = cities.find((c) => c.id === r.base)
    if (city) city.regions.push(r)
    else cities.push({ id: r.base, name: r.city || r.name, regions: [r] })
  }
  return cities
}

/** One chip per city, when there's more than one. */
export function StayChips({ stay }: { stay: StayState }) {
  const cities = citiesOf(stay.regions)
  if (cities.length < 2) return null
  return (
    <FilterChips label="Show city on map">
      {cities.map((c) => (
        <FilterChip key={c.id} active={stay.region?.base === c.id} onClick={() => stay.selectRegion(c.regions[0].id)} count={c.regions.length}>
          {c.name}
        </FilterChip>
      ))}
    </FilterChips>
  )
}

/** Suggested areas to stay in and why; the map highlights the chosen one. */
export function StayView({ places, stay }: { places: Place[]; stay: StayState }) {
  const cities = citiesOf(stay.regions)
  const { collapsed, toggle } = useCollapsed(COLLAPSED_KEY, cities)
  const count = destinationsOf(places).length

  if (cities.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-8 text-center text-sm text-muted-foreground">
        <BedDoubleIcon className="size-6 opacity-60" />
        <p>
          {count === 0
            ? "Save places to visit and eat first. The best area to stay depends on where you're going."
            : stay.regions && stay.progress === null
              ? "No area with enough places to stay was found near your places."
              : "Find the best area to stay."}
        </p>
      </div>
    )
  }

  return cities.map((city) => {
    const isCollapsed = collapsed.includes(city.id)
    const { checkIn, checkOut } = city.regions[0]
    return (
      <SidebarGroup key={city.id}>
        <SidebarGroupLabel
          render={
            <button type="button" onClick={() => toggle(city.id)} aria-expanded={!isCollapsed} title={isCollapsed ? "Show areas" : "Hide areas"} />
          }
          className={cn("h-auto gap-2 py-1 text-left", COLLAPSE_TITLE)}
        >
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-sm font-semibold text-sidebar-foreground">
              <span className="truncate">{city.name}</span>
              <CollapseChevron collapsed={isCollapsed} />
            </span>
            <span className="block truncate font-normal">
              {[checkIn && checkOut && `${formatDayDate(checkIn)} – ${formatDayDate(checkOut)}`, `${city.regions.length} area${city.regions.length === 1 ? "" : "s"}`]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </span>
        </SidebarGroupLabel>
        <CollapsibleContent collapsed={isCollapsed}>
          <SidebarMenu>
            {city.regions.map((r) => {
              const isSelected = r === stay.region
              return (
                <SidebarMenuItem key={r.id}>
                  <SidebarMenuButton size="lg" isActive={isSelected} onClick={() => stay.selectRegion(r.id)} className="h-auto py-2">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{r.name}</span>
                        <span
                          className="ml-auto shrink-0 text-[11px] text-muted-foreground tabular-nums"
                          title="Estimated average trip to your places in this city"
                        >
                          ~{r.minutes} min
                        </span>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{r.headline}</span>
                      {isSelected && (
                        <span className="mt-0.5 grid gap-0.5 text-xs whitespace-normal text-foreground/80">
                          {r.reasons.map((reason) => (
                            <span key={reason}>{reason}</span>
                          ))}
                        </span>
                      )}
                    </span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </CollapsibleContent>
      </SidebarGroup>
    )
  })
}

export function StayFooter({ places, stay }: { places: Place[]; stay: StayState }) {
  const { regions, progress, error, stale, suggest } = stay
  const busy = progress !== null
  const note = progress ?? error ?? (stale ? "Your places or days have changed since these were suggested." : null)
  return (
    <>
      {note && (
        <p role={error && !busy ? "alert" : "status"} className={cn("text-center text-xs", error && !busy ? "text-destructive" : "text-muted-foreground")}>
          {note}
        </p>
      )}
      <Button
        className="w-full border-neutral-200 bg-white text-neutral-900 hover:bg-neutral-100"
        disabled={busy || destinationsOf(places).length === 0}
        onClick={suggest}
      >
        {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
        {regions && !busy ? "Suggest again" : "Suggest where to stay"}
      </Button>
      {useGeoapify && regions && (
        <p className="text-center text-[10px] text-muted-foreground">
          <GeoapifyCredit />© OpenStreetMap
        </p>
      )}
    </>
  )
}
