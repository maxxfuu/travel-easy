import { useState } from "react"
import { CheckIcon } from "lucide-react"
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
import { CATEGORY_COLORS, type Category } from "@/lib/types"
import { t } from "@/lib/i18n"

export function CategoryDialog({
  open,
  onOpenChange,
  initial,
  suggestedColor,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** When set, the dialog edits this category instead of creating one. */
  initial?: Category | null
  suggestedColor?: string
  onSubmit: (name: string, color: string) => void
}) {
  // State is seeded once; the parent remounts this dialog (via key) each time it opens.
  const [name, setName] = useState(initial?.name ?? "")
  const [color, setColor] = useState<string>(initial?.color ?? suggestedColor ?? CATEGORY_COLORS[0])

  const trimmed = name.trim()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!trimmed) return
            onSubmit(trimmed, color)
            onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(initial ? "Edit category" : "New category")}</DialogTitle>
            <DialogDescription>{t("Group your pins, e.g. “Destinations”, “Places to Stay” or “Restaurants”.")}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="category-name">{t("Name")}</Label>
            <Input
              id="category-name"
              autoFocus
              maxLength={200}
              placeholder={t("Restaurants")}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{t("Pin color")}</Label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={t("Color {color}", { color: c })}
                  aria-pressed={c === color}
                  onClick={() => setColor(c)}
                  className="flex size-7 items-center justify-center rounded-full ring-offset-2 ring-offset-popover transition-[scale] duration-150 ease-out hover:scale-105 active:scale-95 motion-reduce:transition-none motion-reduce:hover:scale-100 motion-reduce:active:scale-100 aria-pressed:ring-2 aria-pressed:ring-foreground"
                  style={{ background: c }}
                >
                  {c === color && <CheckIcon className="size-4 text-black/70" />}
                </button>
              ))}
            </div>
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
