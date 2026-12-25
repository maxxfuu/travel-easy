import { StarIcon } from "lucide-react"
import { locale, t } from "@/lib/i18n"
import { useRating } from "@/lib/ratings"
import { cn } from "@/lib/utils"

const Stars = ({ className }: { className: string }) => (
  <span className={cn("flex", className)}>
    {Array.from({ length: 5 }, (_, i) => (
      <StarIcon key={i} className="size-3 shrink-0 fill-current" />
    ))}
  </span>
)

/** "4.1 ★★★★☆ (472)", as on Google Maps. Takes no room when there's none. */
export function PlaceRating({ googlePlaceId, wanted = true, className }: { googlePlaceId?: string; wanted?: boolean; className?: string }) {
  const rating = useRating(googlePlaceId, wanted)
  if (!rating) return null
  const stars = rating.stars.toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })
  const count = rating.count.toLocaleString(locale())
  const label = t("{stars} out of 5 on Google Maps, from {count} ratings", { stars, count })
  return (
    <span data-rating role="img" aria-label={label} title={label} className={cn("flex w-fit items-center gap-1 text-xs text-muted-foreground tabular-nums", className)}>
      <span className="font-medium text-foreground">{stars}</span>
      <span className="relative">
        <Stars className="text-foreground/15" />
        <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${(rating.stars / 5) * 100}%` }}>
          <Stars className="text-[#f5b301]" />
        </span>
      </span>
      <span>({count})</span>
    </span>
  )
}
