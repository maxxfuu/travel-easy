import { useState } from "react"
import { Loader2Icon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { errorText } from "@/lib/api"
import { compareFares, YEN_PER_MINUTE } from "@/lib/fares"
import { formatMinutes } from "@/lib/route"
import type { Place, TravelLeg } from "@/lib/types"
import { locale, t, tr } from "@/lib/i18n"

type Result = Awaited<ReturnType<typeof compareFares>>

/** Looks up fares when asked, since each lookup uses the monthly quota. Results live only here: they can't be stored. */
export function FareCompare({ from, to, leg, date }: { from: Place; to: Place; leg: TravelLeg; date: string }) {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      setResult(await compareFares(from, to, leg, date))
    } catch (e) {
      setError(errorText(e))
    } finally {
      setLoading(false)
    }
  }

  if (!result) {
    return (
      <div className="grid gap-1 py-1">
        <Button variant="outline" size="sm" className="w-fit" disabled={loading} onClick={load}>
          {loading && <Loader2Icon className="animate-spin" />}
          {t(loading ? "Comparing fares…" : "Compare Fares")}
        </Button>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className="grid gap-1.5 py-1">
      {result.length === 0 && <p>{t("NAVITIME found no train routes for this trip.")}</p>}
      {result.map(({ option, labels }) => (
        <div key={labels.join()} className="grid gap-1 rounded-md border border-border p-2">
          <div className="flex flex-wrap items-center gap-1">
            {labels.map((l) => (
              <Badge key={l} variant="secondary">
                {t(l)}
              </Badge>
            ))}
            <span className="ml-auto font-medium text-foreground tabular-nums">
              {option.yen === undefined ? t("Fare unknown") : option.yen === 0 ? t("Free") : `¥${option.yen.toLocaleString(locale())}`}
              {" · "}
              {formatMinutes(option.minutes)}
            </span>
          </div>
          {option.rides.length === 0 && <p>{t("Walk")}</p>}
          {option.rides.map((r, i) => (
            <p key={i}>
              {tr(r.line)}
              {r.from && r.to && `: ${r.from} → ${r.to}`}
            </p>
          ))}
        </div>
      ))}
      <p>
        {t("IC card fares and typical times. Local buses aren't included. Best value counts an hour saved as worth ¥{yen}.", {
          yen: (YEN_PER_MINUTE * 60).toLocaleString(locale()),
        })}
      </p>
    </div>
  )
}
