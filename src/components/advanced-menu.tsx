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
import { downloadItinerary, readItinerary, snapshot, type Itinerary, type Look } from "@/lib/itinerary"
import type { Library } from "@/lib/library"
import type { TravelStore } from "@/lib/store"

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** `current` is the open itinerary, to put away before another takes its place. */
export type Itineraries = {
  library: Library
  onImport: (i: Itinerary) => void
  onSwitch: (id: string, current: Itinerary) => void
  onCreate: (name: string, current: Itinerary) => void
  onRename: (name: string) => void
  onDelete: (current: Itinerary) => void
}

/** Choose between itineraries or start a new one, and move the open one in and out as a file. */
export function AdvancedMenu({ store, look, itineraries }: { store: TravelStore; look: Look; itineraries: Itineraries }) {
  const { library, onImport, onSwitch, onCreate, onRename, onDelete } = itineraries
  const { currentId, items } = library
  const currentName = items.find((i) => i.id === currentId)!.name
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
      toast.error("Couldn't import", { description: (e as Error).message })
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" className="w-full text-muted-foreground" />}>
          <Settings2Icon />
          Advanced
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" className="min-w-52">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Itineraries</DropdownMenuLabel>
            <DropdownMenuRadioGroup
              value={currentId}
              onValueChange={(id: string) => id !== currentId && onSwitch(id, snapshot(store, look))}
              className="max-h-52 overflow-y-auto overscroll-contain"
            >
              {items.map((item) => {
                const places = (item.id === currentId ? store : item.trip)?.places.length ?? 0
                return (
                  <DropdownMenuRadioItem key={item.id} value={item.id} closeOnClick>
                    <span className="truncate">{item.name}</span>
                    <span className="ml-auto shrink-0 pl-2 text-xs text-muted-foreground tabular-nums">{count(places, "place")}</span>
                  </DropdownMenuRadioItem>
                )
              })}
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
          <DropdownMenuItem onClick={() => setNaming((n) => ({ open: true, rename: false, session: n.session + 1 }))}>
            <PlusIcon />
            New itinerary
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setNaming((n) => ({ open: true, rename: true, session: n.session + 1 }))}>
            <PencilIcon />
            Rename itinerary
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => fileRef.current?.click()}>
            <UploadIcon />
            Import itinerary
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={isEmpty}
            onClick={() => {
              downloadItinerary(snapshot(store, look))
              toast.success("Itinerary exported", { description: "The file includes your notes." })
            }}
          >
            <DownloadIcon />
            Export itinerary
          </DropdownMenuItem>
          {items.length > 1 && (
            <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
              <Trash2Icon />
              Delete itinerary
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        aria-label="Itinerary file"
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
        title={`Replace “${currentName}”?`}
        description={
          pending
            ? `The file has ${count(pending.places.length, "place")} and ${count(pending.days.length, "day")}. It replaces everything in this itinerary. To keep both, start a new itinerary first.`
            : ""
        }
        confirmLabel="Replace"
        onConfirm={() => pending && onImport(pending)}
      />

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`Delete “${currentName}”?`}
        description={`This deletes its ${count(store.places.length, "place")} and ${count(store.days.length, "day")} for good. Your other itineraries stay.`}
        onConfirm={() => onDelete(snapshot(store, look))}
      />

      <ItineraryDialog
        key={naming.session}
        open={naming.open}
        onOpenChange={(open) => setNaming((n) => ({ ...n, open }))}
        initialName={naming.rename ? currentName : undefined}
        onSubmit={(name) => (naming.rename ? onRename(name) : onCreate(name, snapshot(store, look)))}
      />
    </>
  )
}
