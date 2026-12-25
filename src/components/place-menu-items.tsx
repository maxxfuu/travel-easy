import { CalendarCheckIcon, CalendarClockIcon, CalendarPlusIcon, ExternalLinkIcon, FolderInputIcon, MartiniIcon, NotebookPenIcon, UtensilsIcon } from "lucide-react"
import { GoogleMapsLogo } from "@/components/logos"
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu"
import { isFoodCategory, MEALS } from "@/lib/meals"
import type { TravelStore } from "@/lib/store"
import type { Category, Place } from "@/lib/types"
import { getLang, t } from "@/lib/i18n"

/** "Add to day", "Move to category", "Meal" (food places), "Notes" and "Open in Google Maps" — shared by the Places and Days views. */
export function PlaceMenuItems({
  place,
  store,
  onMovePlace,
  onEditNotes,
}: {
  place: Place
  store: TravelStore
  onMovePlace: (placeId: string, category: Category) => void
  onEditNotes: (placeId: string) => void
}) {
  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <CalendarPlusIcon />
          {t("Add to day")}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-48">
          {store.days.length === 0 && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">{t("No days yet — create one in the Days tab.")}</div>
          )}
          {store.days.map((d) => {
            const on = d.placeIds.includes(place.id)
            return (
              <DropdownMenuCheckboxItem
                key={d.id}
                checked={on}
                onCheckedChange={() => (on ? store.removePlaceFromDay(d.id, place.id) : store.addPlaceToDay(d.id, place.id))}
              >
                {d.name}
              </DropdownMenuCheckboxItem>
            )
          })}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <FolderInputIcon />
          {t("Move to category")}
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="w-44">
          {store.categories
            .filter((c) => c.id !== place.categoryId)
            .map((c) => (
              <DropdownMenuItem key={c.id} onClick={() => onMovePlace(place.id, c)}>
                <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} />
                {c.name}
              </DropdownMenuItem>
            ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      {isFoodCategory(store.categories.find((c) => c.id === place.categoryId)) ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger>
            <UtensilsIcon />
            {t("Meal")}
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-36">
            {MEALS.map((m) => (
              <DropdownMenuCheckboxItem
                key={m.id}
                checked={place.meal === m.id}
                onCheckedChange={(on) => store.updatePlace(place.id, { meal: on ? m.id : undefined })}
              >
                {t(m.label)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : (
        place.categoryId !== "stays" && (
          <DropdownMenuItem onClick={() => store.updatePlace(place.id, { meal: place.meal === "night" ? undefined : "night" })}>
            <MartiniIcon />
            {t(place.meal === "night" ? "Not a night out" : "Mark as a night out")}
          </DropdownMenuItem>
        )
      )}
      <DropdownMenuItem onClick={() => store.updatePlace(place.id, { booking: place.booking === "needed" ? "done" : place.booking === "done" ? undefined : "needed" })}>
        {place.booking === "needed" ? <CalendarCheckIcon /> : <CalendarClockIcon />}
        {t(place.booking === "needed" ? "Mark as reserved" : place.booking === "done" ? "No reservation" : "Needs a reservation")}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => onEditNotes(place.id)}>
        <NotebookPenIcon />
        {t("Notes")}
      </DropdownMenuItem>
      <DropdownMenuItem
        render={
          <a href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`} target="_blank" rel="noreferrer" />
        }
      >
        <GoogleMapsLogo />
        {t("Open in Google Maps")}
      </DropdownMenuItem>
      {isFoodCategory(store.categories.find((c) => c.id === place.categoryId)) && (
        <DropdownMenuItem
          render={
            <a href={`https://tabelog.com/${getLang() === "zh" ? "tw" : "en"}/rstLst/?sw=${encodeURIComponent(place.name)}`} target="_blank" rel="noreferrer" />
          }
        >
          <ExternalLinkIcon />
          {t("Search Tabelog")}
        </DropdownMenuItem>
      )}
    </>
  )
}
