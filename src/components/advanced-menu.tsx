import { useRef, useState } from "react"
import { DownloadIcon, PencilIcon, PlusIcon, Settings2Icon, Trash2Icon, UploadIcon } from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { ItineraryDialog } from "@/components/itinerary-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { readItinerary, type Itinerary } from "@/lib/itinerary"
import { errorText } from "@/lib/api"
import { exportTrip, getTrip, isBlank, nameOf, nameOr, type Library } from "@/lib/library"
import { loadSidebarWidth } from "@/lib/sidebar-width"
import type { TravelStore } from "@/lib/store"
import { count, t } from "@/lib/i18n"

export type Itineraries = {
  library: Library
  onImport: (i: Itinerary) => void
  onSwitch: (id: string) => void
  onCreate: (name: string) => void
  onRename: (name: string) => void
  onDelete: () => void
}

/** Choose between itineraries or start a new one, and move the open one in and out as a file. */
export function AdvancedMenu({ store, itineraries }: { store: TravelStore; itineraries: Itineraries }) {
  const { library, onImport, onSwitch, onCreate, onRename, onDelete } = itineraries
  const { currentId, items } = library
  const currentName = nameOf(library)
  /** Everything has been deleted, or nothing started yet. */
  const none = items.length === 1 && isBlank(getTrip())
  const [naming, setNaming] = useState({ open: false, rename: false, session: 0 })
  const [deleting, setDeleting] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<Itinerary | null>(null)
  const isEmpty = store.places.length === 0 && store.days.length === 0

  const choose = async (file: File) => {
    try {
      const itinerary = await readItinerary(file)
      if (isEmpty) onImport(itinerary)
      else setPending(itinerary)
    } catch (e) {
      toast.error(t("Couldn't import"), { description: errorText(e) })
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" className="w-full text-muted-foreground" />}>
          <Settings2Icon />
          {t("Advanced")}
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" className="min-w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>{t("Itineraries")}</DropdownMenuLabel>
            {none && <p className="px-2 py-1.5 text-xs text-muted-foreground">{t("No itineraries yet")}</p>}
            <DropdownMenuRadioGroup
              value={currentId}
              onValueChange={(id: string) => id !== currentId && onSwitch(id)}
              className="max-h-52 overflow-y-auto overscroll-contain"
            >
              {(none ? [] : items).map((item) => {
                const places = item.id === currentId ? store.places.length : item.placeCount
                return (
                  <DropdownMenuRadioItem key={item.id} value={item.id} closeOnClick>
                    <span className="truncate">{nameOr(item.name)}</span>
                    <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{count(places, "place")}</span>
                  </DropdownMenuRadioItem>
                )
              })}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuItem onClick={() => setNaming((n) => ({ open: true, rename: false, session: n.session + 1 }))}>
            <PlusIcon />
            {t("New itinerary")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setNaming((n) => ({ open: true, rename: true, session: n.session + 1 }))}>
            <PencilIcon />
            {t("Rename itinerary")}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => fileRef.current?.click()}>
            <UploadIcon />
            {t("Import itinerary")}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={isEmpty}
            onClick={() => {
              exportTrip(loadSidebarWidth())
              toast.success(t("Itinerary exported"), { description: t("The file includes your notes.") })
            }}
          >
            <DownloadIcon />
            {t("Export itinerary")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" disabled={none} onClick={() => setDeleting(true)}>
            <Trash2Icon />
            {t("Delete itinerary")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        aria-label={t("Itinerary file")}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = "" // so the same file can be chosen again
          if (file) void choose(file)
        }}
      />

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={t("Replace “{name}”?", { name: currentName })}
        description={t("The file replaces everything in it. It's permanent!")}
        confirmLabel={t("Replace")}
        onConfirm={() => pending && onImport(pending)}
      />

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("Are you sure you want to delete “{name}”?", { name: currentName })}
        description={t("It's permanent!")}
        onConfirm={() => onDelete()}
      />

      <ItineraryDialog
        key={naming.session}
        open={naming.open}
        onOpenChange={(open) => setNaming((n) => ({ ...n, open }))}
        initialName={naming.rename ? currentName : undefined}
        onSubmit={(name) => {
          if (!naming.rename) onCreate(name)
          else if (name !== currentName) onRename(name)
        }}
      />
    </>
  )
}
