import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { t } from "@/lib/i18n"

/** Name a new itinerary, or rename the open one. The parent remounts it (via key) each time it opens. */
export function ItineraryDialog({
  open,
  onOpenChange,
  initialName,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Set when renaming. */
  initialName?: string
  onSubmit: (name: string) => void
}) {
  const [name, setName] = useState(initialName ?? "")
  const trimmed = name.trim()
  const renaming = initialName !== undefined
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!trimmed) return
            onOpenChange(false)
            onSubmit(trimmed)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(renaming ? "Rename itinerary" : "New itinerary")}</DialogTitle>
            {!renaming && <DialogDescription>{t("Starts empty. Your current one stays saved under Advanced.")}</DialogDescription>}
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="itinerary-name">{t("Name")}</Label>
            <Input id="itinerary-name" autoFocus maxLength={60} placeholder={t("Summer in Italy")} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={!trimmed}>
              {t(renaming ? "Save" : "Create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
