import { useState } from "react"
import { PlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import type { Category, Day } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Where a new place goes: any days, then a category, which saves it. The same wherever a place is added from. */
export function SaveOptions({
  categories,
  days,
  defaultDayIds,
  disabled,
  onSave,
  onNewCategory,
}: {
  categories: Category[]
  days: Day[]
  /** Days pre-ticked (the day currently shown, if any). */
  defaultDayIds: string[]
  disabled?: boolean
  onSave: (categoryId: string, dayIds: string[]) => void
  /** Opens the new-category dialog; the place is saved into whatever gets created. */
  onNewCategory: (dayIds: string[]) => void
}) {
  const [dayIds, setDayIds] = useState<string[]>(defaultDayIds)
  return (
    <>
      {days.length > 0 && (
        <div className="grid gap-1.5">
          <span className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">
            {t("Add to day")} <span className="normal-case">{t("(optional)")}</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {days.map((d) => {
              const on = dayIds.includes(d.id)
              return (
                <button
                  key={d.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setDayIds((ids) => (on ? ids.filter((x) => x !== d.id) : [...ids, d.id]))}
                  className={cn(
                    "h-6 rounded-full border px-2 text-xs pointer-coarse:h-8 pointer-coarse:px-3 transition-[color,background-color,border-color,scale] duration-150 active:scale-[0.97] motion-reduce:active:scale-100",
                    on ? "border-transparent bg-[#ea4335] text-white" : "border-sidebar-border bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  {d.name}
                </button>
              )
            })}
          </div>
        </div>
      )}
      <div className="grid gap-1.5">
        <span className="text-[0.6875rem] font-medium tracking-wide text-muted-foreground uppercase">{t("Save to category")}</span>
        <div className="flex flex-wrap gap-1.5">
          {categories.map((c) => (
            <Button key={c.id} size="sm" variant="outline" disabled={disabled} focusableWhenDisabled onClick={() => onSave(c.id, dayIds)}>
              <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} />
              {c.name}
            </Button>
          ))}
          <Button size="sm" variant="ghost" disabled={disabled} focusableWhenDisabled onClick={() => onNewCategory(dayIds)}>
            <PlusIcon />
            {t("New")}
          </Button>
        </div>
      </div>
    </>
  )
}
