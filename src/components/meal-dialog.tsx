import { useState } from "react"
import { CircleHelpIcon, CoffeeIcon, MartiniIcon, MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { MEALS } from "@/lib/meals"
import type { Meal, Place } from "@/lib/types"
import { t } from "@/lib/i18n"

const ICONS = { breakfast: CoffeeIcon, lunch: SunIcon, dinner: MoonIcon, night: MartiniIcon, unsure: CircleHelpIcon }

/** Asks which meal a place is for, right after it lands in a food category. */
export function MealDialog({ place, onPick, onClose }: { place: Place; onPick: (meal: Meal) => void; onClose: () => void }) {
  // Closes first and unmounts after, so the exit animation can play.
  const [open, setOpen] = useState(true)
  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Which meal is {name} for?", { name: place.name })}</DialogTitle>
          <DialogDescription>{t("You can change this later from the place's menu.")}</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {MEALS.map(({ id, label }) => {
            const Icon = ICONS[id]
            return (
              <Button
                key={id}
                variant={place.meal === id ? "default" : "outline"}
                className="h-auto flex-col gap-1.5 py-3 last:odd:col-span-2"
                onClick={() => {
                  onPick(id)
                  setOpen(false)
                }}
              >
                <Icon className="size-5" />
                {t(label)}
              </Button>
            )
          })}
        </div>
      </DialogContent>
    </Dialog>
  )
}
