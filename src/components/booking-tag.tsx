import { CalendarCheckIcon, CalendarClockIcon } from "lucide-react"
import type { Place } from "@/lib/types"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Flags a place that has to be booked ahead, until someone says that's done. */
export function BookingTag({ booking, className }: { booking: Place["booking"]; className?: string }) {
  if (!booking) return null
  const isDone = booking === "done"
  const Icon = isDone ? CalendarCheckIcon : CalendarClockIcon
  return (
    <span
      data-booking={booking}
      className={cn(
        "flex w-fit max-w-full items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.6875rem] font-medium",
        isDone ? "text-emerald-700 dark:text-emerald-400" : "bg-amber-500/15 text-amber-800 dark:text-amber-300",
        className,
      )}
    >
      <Icon className={cn("size-3! shrink-0", isDone ? "text-emerald-600 dark:text-emerald-400" : "text-amber-600 dark:text-amber-400")} />
      <span className="truncate">{t(isDone ? "Reserved" : "Reservation Needed")}</span>
    </span>
  )
}
