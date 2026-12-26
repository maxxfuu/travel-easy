import { ChevronDownIcon, UserIcon, UsersIcon } from "lucide-react"
import type { Itineraries } from "@/components/advanced-menu"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { count, t } from "@/lib/i18n"
import { getTrip, isBlank, nameOr } from "@/lib/library"

/** The arrow beside the title, for going to another itinerary. `placeCount` is the open one's, which may have changed since it was opened. */
export function ItinerarySwitcher({ itineraries: { library, onSwitch }, placeCount }: { itineraries: Itineraries; placeCount: number }) {
  const { currentId, items } = library
  /** Everything has been deleted, or nothing started yet. */
  const none = items.length === 1 && isBlank(getTrip())
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={t("Switch Itinerary")} title={t("Switch Itinerary")} className="group -ml-1.5 shrink-0 text-muted-foreground pointer-coarse:size-10" />}
      >
        <ChevronDownIcon className="transition-transform duration-200 ease-drawer group-aria-expanded:rotate-180 motion-reduce:transition-none" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>{t("Itineraries")}</DropdownMenuLabel>
          {none && <p className="px-2 py-1.5 text-xs text-muted-foreground">{t("No itineraries yet")}</p>}
          <DropdownMenuRadioGroup value={currentId} onValueChange={(id: string) => id !== currentId && onSwitch(id)} className="max-h-52 overflow-y-auto overscroll-contain">
            {(none ? [] : items).map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id} closeOnClick>
                {item.role ? <UsersIcon aria-hidden className="text-muted-foreground" /> : <UserIcon aria-hidden className="text-muted-foreground" />}
                <span className="truncate">{nameOr(item.name)}</span>
                {item.role && <span className="sr-only">{t("Group")}</span>}
                <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{count(item.id === currentId ? placeCount : item.placeCount, "place")}</span>
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
