import { useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { addDays, todayIso } from "@/lib/geo"
import { cn } from "@/lib/utils"
import { dateLocale, t } from "@/lib/i18n"

const show = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(dateLocale(), { ...options, timeZone: "UTC" })
const monthOf = (iso: string) => `${iso.slice(0, 7)}-01`
const addMonths = (month: string, n: number) => {
  const d = new Date(`${month}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 10)
}
const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

/** A month to pick check-in and then check-out from. */
export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (from: string, to: string) => void }) {
  const today = todayIso()
  const [month, setMonth] = useState(monthOf(from || today))
  /** Check-in, while check-out is still to be picked. */
  const [start, setStart] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  /** The one day Tab stops at; the arrow keys move it. */
  const [cursor, setCursor] = useState(from || today)
  const gridRef = useRef<HTMLDivElement>(null)

  const first = start ?? from
  const last = start ? (hovered && hovered > start ? hovered : start) : to
  const blanks = new Date(`${month}T00:00:00Z`).getUTCDay()
  const days: string[] = []
  for (let d = month; monthOf(d) === month; d = addDays(d, 1)) days.push(d)
  const stop = days.includes(cursor) && cursor >= today ? cursor : days.find((d) => d >= today)

  const pick = (day: string) => {
    setCursor(day)
    if (start && day > start) onChange(start, day)
    else setStart(day)
  }

  return (
    <div>
      <div className="flex items-center justify-between pb-2">
        <Button size="icon-sm" variant="ghost" aria-label={t("Previous month")} disabled={month <= monthOf(today)} onClick={() => setMonth(addMonths(month, -1))}>
          <ChevronLeftIcon />
        </Button>
        <span className="text-sm font-medium" aria-live="polite">
          {show(month, { month: "long", year: "numeric" })}
        </span>
        <Button size="icon-sm" variant="ghost" aria-label={t("Next month")} onClick={() => setMonth(addMonths(month, 1))}>
          <ChevronRightIcon />
        </Button>
      </div>
      <div className="grid grid-cols-7 pb-1 text-center text-[0.6875rem] text-muted-foreground" aria-hidden>
        {(["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const).map((d) => (
          <span key={d}>{t(d)}</span>
        ))}
      </div>
      <div
        ref={gridRef}
        role="group"
        aria-label={t(start ? "Choose check-out" : "Choose check-in")}
        className="grid grid-cols-7 gap-y-0.5"
        onPointerLeave={() => setHovered(null)}
        onKeyDown={(e) => {
          if (!MOVES[e.key] || !stop) return
          e.preventDefault()
          const next = addDays(stop, MOVES[e.key])
          if (next < today) return
          setCursor(next)
          setHovered(next)
          setMonth(monthOf(next))
          requestAnimationFrame(() => gridRef.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus())
        }}
      >
        {days.map((day, i) => {
          const isEnd = day === first || day === last
          const inRange = !!first && !!last && first !== last && day >= first && day <= last
          return (
            <button
              key={day}
              type="button"
              data-day={day}
              disabled={day < today}
              tabIndex={day === stop ? 0 : -1}
              aria-label={show(day, { weekday: "long", month: "long", day: "numeric" })}
              aria-pressed={isEnd || inRange}
              style={i === 0 ? { gridColumnStart: blanks + 1 } : undefined}
              onClick={() => pick(day)}
              onPointerEnter={() => setHovered(day)}
              className={cn(
                "group/day h-9 text-[0.8125rem] tabular-nums outline-none disabled:text-muted-foreground/40",
                inRange && "bg-muted",
                day === first && "rounded-l-full",
                day === last && "rounded-r-full",
              )}
            >
              <span
                className={cn(
                  "mx-auto flex size-9 items-center justify-center rounded-full transition-[background-color] duration-100 group-focus-visible/day:ring-3 group-focus-visible/day:ring-ring/50",
                  isEnd ? "bg-primary font-medium text-primary-foreground" : "group-enabled/day:group-hover/day:bg-foreground/8",
                )}
              >
                {Number(day.slice(8))}
              </span>
            </button>
          )
        })}
      </div>
      <p className="pt-2 text-center text-xs text-muted-foreground" aria-live="polite">
        {t(start ? "Now pick check-out" : "Pick check-in, then check-out")}
      </p>
    </div>
  )
}
