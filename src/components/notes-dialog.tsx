import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import type { Place } from "@/lib/types"
import { t } from "@/lib/i18n"

/** Free-form notes about a place. Mount it to open; saving an empty note removes it. */
export function NotesDialog({ place, onSave, onClose }: { place: Place; onSave: (notes: string) => void; onClose: () => void }) {
  // Closes first and unmounts after, so the exit animation can play.
  const [open, setOpen] = useState(true)
  const [before] = useState(place.notes ?? "")
  const [text, setText] = useState(before)
  const save = () => {
    // Someone else may have written there meanwhile. Not touched here means theirs stays.
    if (text !== before) onSave(text.trim())
    setOpen(false)
  }
  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <DialogHeader>
            <DialogTitle>{place.name}</DialogTitle>
          </DialogHeader>
          <textarea
            autoFocus
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault()
                save()
              }
            }}
            rows={5}
            maxLength={20_000}
            aria-label={t("Notes about {name}", { name: place.name })}
            placeholder={t("Opening hours, what to order, booking details…")}
            className="max-h-[50svh] w-full resize-y rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit">{t("Save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
