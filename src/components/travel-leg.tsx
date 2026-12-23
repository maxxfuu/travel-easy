import { BikeIcon, BusIcon, FootprintsIcon, PlaneIcon, ShipIcon, TrainFrontIcon, TramFrontIcon } from "lucide-react"
import { GoogleMapsLogo } from "@/components/logos"
import { FareCompare } from "@/components/fare-compare"
import { canCompareFares } from "@/lib/fares"
import { describeOthers, describeStep, directionsUrl, formatMinutes, legSummary } from "@/lib/route"
import type { Place, TravelLeg, TravelStep } from "@/lib/types"
import { t } from "@/lib/i18n"

const ICONS: Record<TravelStep["mode"], typeof BusIcon> = {
  walk: FootprintsIcon,
  bike: BikeIcon,
  train: TrainFrontIcon,
  subway: TrainFrontIcon,
  tram: TramFrontIcon,
  bus: BusIcon,
  ferry: ShipIcon,
  flight: PlaneIcon,
}

/** How to get from one stop to the next: a one-line summary that expands into step-by-step notes. */
export function TravelLegNote({
  from,
  to,
  leg,
  date,
  defaultOpen,
}: {
  from: Place
  to: Place
  leg: TravelLeg
  /** The day's ISO date, or "" when it has none. */
  date: string
  defaultOpen?: boolean
}) {
  const main = leg.steps.find((s) => s.mode !== "walk") ?? leg.steps[0]
  const Icon = ICONS[main.mode]
  return (
    <details open={defaultOpen} className="text-xs text-muted-foreground">
      <summary className="flex cursor-pointer list-none items-center gap-1.5 rounded px-1 py-0.5 hover:text-foreground [&::-webkit-details-marker]:hidden">
        <Icon className="size-3.5 shrink-0" />
        <span className="truncate">{legSummary(leg)}</span>
        <span className="ml-auto shrink-0 tabular-nums">{formatMinutes(leg.minutes)}</span>
      </summary>
      <div className="grid gap-1 py-1 pl-6">
        {leg.steps.map((s, i) => (
          <p key={i}>{describeStep(s)}</p>
        ))}
        {describeOthers(leg) && <p>{describeOthers(leg)}</p>}
        {leg.noTransit && <p>{t("No train or bus found in the open timetables. Check Google Maps.")}</p>}
        {canCompareFares(from, to, leg) && (
          <FareCompare key={`${from.id} ${to.id} ${date}`} from={from} to={to} leg={leg} date={date} />
        )}
        <a
          href={directionsUrl(from, to, leg)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-foreground underline underline-offset-2"
        >
          <GoogleMapsLogo className="size-3.5 shrink-0" />
          {t("Directions in Google Maps")}
        </a>
      </div>
    </details>
  )
}
