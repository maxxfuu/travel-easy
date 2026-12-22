import { useState } from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import type { Day } from "@/lib/types"
import { t } from "@/lib/i18n"

/** Create or edit a day. The parent remounts it (via key) each time it opens. */
export function DayDialog({
  open,
  onOpenChange,
  initial,
  suggestedName,
  suggestedDate,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initial?: Day | null
  suggestedName: string
  suggestedDate: string
  onSubmit: (name: string, date: string) => void
}) {
  const [name, setName] = useState(initial?.name ?? suggestedName)
  const [date, setDate] = useState(initial?.date ?? suggestedDate)
  const trimmed = name.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!trimmed) return
            onSubmit(trimmed, date)
            onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(initial ? "Edit day" : "New day")}</DialogTitle>
            <DialogDescription>{t("Plan which saved places you'll visit on this day.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="day-name">{t("Name")}</Label>
            <Input id="day-name" autoFocus maxLength={200} value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="day-date">{t("Date (optional)")}</Label>
            <Input id="day-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={!trimmed}>
              {t(initial ? "Save" : "Create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
