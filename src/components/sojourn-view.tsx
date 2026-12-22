import { Loader2Icon, SparklesIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { Sojourn } from "@/hooks/use-sojourn"
import { destinationsOf } from "@/lib/sojourn"
import type { Place } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Suggests areas to stay in and says why; the map highlights the chosen one. */
export function SojournView({ places, sojourn }: { places: Place[]; sojourn: Sojourn }) {
  const { regions, region, progress, error, stale, suggest, selectRegion } = sojourn
  const count = destinationsOf(places).length
  const busy = progress !== null

  return (
    <div className="grid gap-3 p-3">
      {!regions && (
        <p className="text-sm text-muted-foreground">
          {count === 0
            ? "Save some restaurants and places to visit first. The best area to stay depends on where you're going."
            : `Find the best area to stay for the ${count} place${count === 1 ? "" : "s"} you've saved.`}
        </p>
      )}
      <Button className="bg-[#1a73e8] text-white hover:bg-[#1765cc]" disabled={count === 0 || busy} onClick={suggest}>
        {busy ? <Loader2Icon className="animate-spin" /> : <SparklesIcon />}
        {regions ? "Suggest again" : "Suggest where to stay"}
      </Button>
      {busy && (
        <p role="status" className="text-xs text-muted-foreground">
          {progress}
        </p>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      {stale && !busy && <p className="text-xs text-muted-foreground">Your places or days have changed since these were suggested.</p>}
      {regions?.length === 0 && !busy && (
        <p className="text-sm text-muted-foreground">No area with enough places to stay was found near your places.</p>
      )}
      {regions?.map((r, i) => (
        <div key={r.id} className="grid gap-2">
          {r.city !== regions[i - 1]?.city && r.city && <h3 className="pt-1 text-xs font-medium text-muted-foreground">{r.city}</h3>}
          <button
            type="button"
            aria-pressed={r === region}
            onClick={() => selectRegion(r.id)}
            className={cn(
              "grid gap-1 rounded-lg border p-3 text-left text-xs transition-colors",
              r === region ? "border-[#1a73e8] bg-[#1a73e8]/5" : "border-border hover:bg-sidebar-accent",
            )}
          >
            <span className="text-sm font-semibold">{r.name}</span>
            <span className="font-medium text-[#1a73e8]">{r.headline}</span>
            <ul className="grid list-disc gap-0.5 pl-4 text-muted-foreground">
              {r.reasons.map((reason) => (
                <li key={reason}>{reason}</li>
              ))}
            </ul>
          </button>
        </div>
      ))}
      {!!regions?.length && (
        <p className="text-xs text-muted-foreground">Travel times are estimates from straight-line distances. Areas and stays: © OpenStreetMap.</p>
      )}
    </div>
  )
}
