import { useRef, useState } from "react"
import { DownloadIcon, Settings2Icon, UploadIcon } from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { downloadItinerary, readItinerary, type Itinerary, type Look } from "@/lib/itinerary"
import type { TravelStore } from "@/lib/store"

const count = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`

/** Import and export of the whole itinerary, as a file. */
export function AdvancedMenu({ store, look, onImport }: { store: TravelStore; look: Look; onImport: (i: Itinerary) => void }) {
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
        <DropdownMenuContent side="top">
          <DropdownMenuItem onClick={() => fileRef.current?.click()}>
            <UploadIcon />
            Import itinerary
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={isEmpty}
            onClick={() => {
              downloadItinerary(store, look)
              toast.success("Itinerary exported", { description: "The file includes your notes." })
            }}
          >
            <DownloadIcon />
            Export itinerary
          </DropdownMenuItem>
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
        title="Replace your itinerary?"
        description={
          pending
            ? `The file has ${count(pending.places.length, "place")} and ${count(pending.days.length, "day")}. It replaces everything you have now. To keep a copy, export yours first.`
            : ""
        }
        confirmLabel="Replace"
        onConfirm={() => pending && onImport(pending)}
      />
    </>
  )
}
