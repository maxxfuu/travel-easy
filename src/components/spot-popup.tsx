import { useEffect, useState } from "react"
import { Loader2Icon, PlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { PLATFORMS, type FoundSpot } from "@/lib/sky"

/** The card of a spot Sky found: what was said about it, where, and a way to add it to the trip. */
export function SpotPopup({ spot, onAdd }: { spot: FoundSpot; onAdd: (spot: FoundSpot) => Promise<void> }) {
  const [adding, setAdding] = useState(false)
  // Google first gave the address in the language spoken there.
  const [address, setAddress] = useState(spot.address)
  useEffect(() => {
    let gone = false
    if (spot.googlePlaceId) void spot.resolve().then((found) => !gone && setAddress(found.address))
    return () => {
      gone = true
    }
  }, [spot])
  const platform = PLATFORMS[spot.source.platform]
  return (
    <div className="w-60 space-y-1.5 font-sans">
      <div className="pr-5 text-sm font-semibold text-foreground">{spot.name}</div>
      <div className="line-clamp-2 text-xs text-muted-foreground">{address}</div>
      <p className="max-h-24 overflow-y-auto text-xs text-foreground">{spot.said}</p>
      <a className="block text-xs underline underline-offset-2" href={spot.source.url} target="_blank" rel="noreferrer">
        {spot.source.author ? t("{who} on {site}", { who: spot.source.author, site: platform }) : t("See it on {site}", { site: platform })}
      </a>
      <Button
        size="sm"
        className="mt-1 w-full pointer-coarse:h-10"
        disabled={adding}
        focusableWhenDisabled
        onClick={async () => {
          setAdding(true)
          await onAdd(spot)
        }}
      >
        {adding ? <Loader2Icon className="animate-spin motion-reduce:animate-none" /> : <PlusIcon />}
        {t("Add to trip")}
      </Button>
    </div>
  )
}
