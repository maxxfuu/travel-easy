import { useEffect, useState } from "react"
import { Loader2Icon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { TravelLegNote } from "@/components/travel-leg"
import { getSettings, saveSettings } from "@/lib/library"
import { isFoodCategory } from "@/lib/meals"
import { isNight, planMeals, type PlannedMeal } from "@/lib/meal-guess"
import { formatClock, formatMinutes, planRoute, type RoutePlan, type StopKind } from "@/lib/route"
import type { Category, Day, Place, TravelLeg } from "@/lib/types"
import { msg, t, tr } from "@/lib/i18n"

/** Works out the best order for a day, meals included, and previews it. Mount it to start; nothing changes until applied. */
export function RouteDialog({
  day,
  stops,
  categories,
  onClose,
  onApply,
}: {
  day: Day
  stops: Place[]
  categories: Category[]
  onClose: () => void
  onApply: (placeIds: string[], legs: TravelLeg[]) => void
}) {
  // Closes first and unmounts after, so the exit animation can play.
  const [open, setOpen] = useState(true)
  // The plan is for the stops as they were when the dialog opened.
  const [input] = useState({ stops, date: day.date, categories })
  const [bikes, setBikes] = useState(() => getSettings()?.routeBikes ?? true)
  /** Meals the user corrected here; they win over tags and guesses. */
  const [chosenMeals, setChosenMeals] = useState<Record<string, PlannedMeal["meal"]>>({})
  const [meals, setMeals] = useState<Map<string, PlannedMeal>>(new Map())
  const [progress, setProgress] = useState<string>(msg("Starting…"))
  const [plan, setPlan] = useState<RoutePlan | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const ctrl = new AbortController()
    const onProgress = (m: string) => !ctrl.signal.aborted && setProgress(m)
    const run = async () => {
      const category = (p: Place) => input.categories.find((c) => c.id === p.categoryId)
      // Sky puts a whole trip in one category, and says which places are for a meal.
      const food = input.stops.filter((p) => isFoodCategory(category(p)) || chosenMeals[p.id] || (isNight(p) && p.categoryId !== "stays") || (p.meal && p.categoryId !== "destinations" && p.categoryId !== "stays"))
      onProgress(msg("Working out which meal each food place suits…"))
      const planned = await planMeals(food.map((p) => (chosenMeals[p.id] ? { ...p, meal: chosenMeals[p.id] } : p)), ctrl.signal)
      const kinds = input.stops.map((p): StopKind => planned.get(p.id)?.meal ?? (p.categoryId === "stays" ? "stay" : "sight"))
      const result = await planRoute(input.stops, { date: input.date, kinds, bikes, signal: ctrl.signal, onProgress })
      if (ctrl.signal.aborted) return
      setMeals(planned)
      setPlan(result)
    }
    run()
      .catch((e: Error) => {
        if (ctrl.signal.aborted) return
        setError(e.message.startsWith("The timetable") ? e.message : msg("Couldn't reach the route services. Check your connection and try again."))
      })
    return () => ctrl.abort()
  }, [input, bikes, chosenMeals])

  const restart = () => {
    setPlan(null)
    setError(null)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen} onOpenChangeComplete={(isOpen) => !isOpen && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("Best route for {day}", { day: day.name })}</DialogTitle>
          <DialogDescription>
            {plan
              ? plan.unchanged
                ? t("Your current order is already the best found: about {time} of travel.", { time: formatMinutes(plan.minutes) })
                : plan.minutes < plan.currentMinutes
                  ? t("About {time} of travel, down from {before}.", { time: formatMinutes(plan.minutes), before: formatMinutes(plan.currentMinutes) })
                  : t("About {time} of travel ({before} now), with meals at better times.", { time: formatMinutes(plan.minutes), before: formatMinutes(plan.currentMinutes) })
              : t("Planning around your meals and comparing ways to get between stops.")}
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <p className="text-sm text-destructive">{tr(error)}</p>
        ) : !plan ? (
          <p className="flex items-center gap-2 py-4 text-sm text-muted-foreground" role="status">
            <Loader2Icon className="size-4 animate-spin" />
            {tr(progress)}
          </p>
        ) : (
          <>
            <ol className="grid grid-cols-1 max-h-[max(9rem,min(50svh,100svh-25rem))] gap-2 overflow-y-auto">
              {plan.order.map((p, i) => (
                <li
                  key={p.id}
                  className="grid grid-cols-1 gap-2 transition-[opacity,translate] duration-200 ease-out starting:translate-y-1.5 starting:opacity-0 motion-reduce:transition-none"
                  style={{ transitionDelay: `${Math.min(i, 5) * 40}ms` }}
                >
                  {i > 0 && (
                    <div className="ml-2.5 border-l-2 border-dotted border-border pl-4">
                      <TravelLegNote from={plan.order[i - 1]} to={p} leg={plan.legs[i - 1]} date={day.date} defaultOpen />
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-sm font-medium">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-[#ea4335] text-[0.625rem] font-bold text-white tabular-nums">
                      {i + 1}
                    </span>
                    <span className="truncate">{p.name}</span>
                    <span className="ml-auto shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
                      ~{formatClock(plan.arrivals[i])}
                    </span>
                  </div>
                  {meals.has(p.id) && (
                    <div className="ml-7 grid gap-1 text-xs text-muted-foreground">
                      <select
                        aria-label={t("Meal at {name}", { name: p.name })}
                        value={meals.get(p.id)!.meal}
                        onChange={(e) => {
                          setChosenMeals((m) => ({ ...m, [p.id]: e.target.value as PlannedMeal["meal"] }))
                          restart()
                        }}
                        className="h-6 w-fit rounded-md border border-input bg-background px-1 text-xs text-foreground"
                      >
                        <option value="breakfast">{t("Breakfast")}</option>
                        <option value="lunch">{t("Lunch")}</option>
                        <option value="dinner">{t("Dinner")}</option>
                        <option value="night">{t("Night out")}</option>
                      </select>
                      {meals.get(p.id)!.reason && <p>{t("Best guess: {reason}.", { reason: tr(meals.get(p.id)!.reason!) })}</p>}
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <p className="text-xs text-muted-foreground">
              {t("Times are rough: they assume about 75 min per sight and mid-morning timetables. Sights' opening hours aren't checked, and some bus routes may be missing.")}
            </p>
          </>
        )}

        <div className="flex items-center justify-between gap-4">
          <Label htmlFor="route-bikes" className="grid gap-1 leading-tight">
            {t("Include cycling")}
            <span className="text-xs font-normal text-muted-foreground">{t("Rental or shared bikes")}</span>
          </Label>
          <Switch
            id="route-bikes"
            checked={bikes}
            onCheckedChange={(on) => {
              setBikes(on)
              saveSettings({ routeBikes: on })
              restart()
            }}
          />
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            {t("Cancel")}
          </Button>
          <Button
            disabled={!plan}
            onClick={() => {
              if (!plan) return
              onApply(plan.order.map((p) => p.id), plan.legs)
              setOpen(false)
            }}
          >
            {t(plan?.unchanged ? "Save travel notes" : "Use this route")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
