import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { CandidatePhoto } from "@/components/candidate-photo"
import { PlatformLogo } from "@/components/logos"
import { SaveOptions } from "@/components/save-options"
import { t } from "@/lib/i18n"
import { chatInset } from "@/lib/map-view"
import { PLATFORMS, type FoundSpot } from "@/lib/sky"
import type { Candidate, Category, Day } from "@/lib/types"

/** The pin and the search box, above and below the card. */
const AROUND = 134

/**
 * The card of a spot Sky found: a photo, what was said about it and where, and the same choices for saving it as the
 * search box gives.
 */
export function SpotPopup({
  spot,
  categories,
  days,
  defaultDayIds,
  onSave,
  onNewCategory,
}: {
  spot: FoundSpot
  categories: Category[]
  days: Day[]
  defaultDayIds: string[]
  onSave: (place: Candidate, categoryId: string, dayIds: string[]) => void
  onNewCategory: (place: Candidate, dayIds: string[]) => void
}) {
  const [name, setName] = useState(spot.name)
  /** With what finds its photo, and its address in the language someone reads. */
  const [place, setPlace] = useState<Candidate | null>(null)
  useEffect(() => {
    let gone = false
    void spot
      .resolve()
      .catch(() => spot)
      .then(({ address, lat, lng, wikidata, website, googlePlaceId }) => !gone && setPlace({ name: spot.name, address, lat, lng, wikidata, website, googlePlaceId }))
    return () => {
      gone = true
    }
  }, [spot])
  // As tall as fits between the search box and Sky's answer, and no wider than the map.
  const card = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const { innerHeight } = window
    card.current!.style.maxHeight = `${Math.max(innerHeight - chatInset(innerHeight) - AROUND, 180)}px`
    const map = document.querySelector(".map-chat")?.parentElement
    if (map) card.current!.style.maxWidth = `${map.clientWidth - 64}px`
  }, [])
  const named = () => ({ ...place!, name: name.trim() || spot.name })
  const { said, source } = spot
  const platform = source && PLATFORMS[source.platform]
  return (
    <div ref={card} data-spot-card className="@container w-[min(38rem,calc(100vw-5rem))] overflow-y-auto overscroll-contain font-sans">
      <div className="flex flex-col gap-3 @md:flex-row">
        {place ? <CandidatePhoto candidate={place} /> : <div className="h-28 shrink-0 animate-pulse rounded-md bg-muted @md:h-auto @md:min-h-28 @md:w-40" />}
        <div className="grid min-w-0 flex-1 content-start gap-3">
          <div className="space-y-1">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-label={t("Place name")}
              className="w-full rounded bg-transparent pr-5 text-sm font-medium text-foreground outline-none focus:ring-1 focus:ring-ring"
            />
            <div className="line-clamp-2 text-xs text-muted-foreground">{(place ?? spot).address}</div>
            {said && <div className="text-xs text-foreground">{said}</div>}
            {source && (
              <a
                data-slot="source"
                className="flex w-fit max-w-full items-center gap-1.5 py-0.5 text-xs font-medium text-foreground! underline-offset-2 hover:underline"
                href={source.url}
                target="_blank"
                rel="noreferrer"
                aria-label={source.author ? t("{who} on {site}", { who: `@${source.author}`, site: platform! }) : t("See it on {site}", { site: platform! })}
              >
                <PlatformLogo platform={source.platform} className="size-3.5 shrink-0" />
                <span className="truncate">{source.author ? `@${source.author}` : platform}</span>
              </a>
            )}
          </div>
          <SaveOptions
            categories={categories}
            days={days}
            defaultDayIds={defaultDayIds}
            disabled={!place}
            onSave={(categoryId, dayIds) => onSave(named(), categoryId, dayIds)}
            onNewCategory={(dayIds) => onNewCategory(named(), dayIds)}
          />
        </div>
      </div>
    </div>
  )
}
