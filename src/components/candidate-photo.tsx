import { usePlaceInfo } from "@/lib/place-info"
import type { Candidate } from "@/lib/types"
import { t } from "@/lib/i18n"

/** Photo of a search result, shown before it's saved. Takes no space when there isn't one. */
export function CandidatePhoto({ candidate }: { candidate: Candidate }) {
  const info = usePlaceInfo(candidate)
  if (info === undefined) return <div className="h-28 shrink-0 animate-pulse rounded-md bg-muted @md:h-auto @md:min-h-28 @md:w-40" />
  if (!info.image) return null
  return (
    <figure className="relative h-28 shrink-0 overflow-hidden rounded-md bg-muted @md:h-auto @md:min-h-28 @md:w-40">
      <img src={info.image} alt={candidate.name} className="absolute inset-0 size-full object-cover" />
      {info.credit && <PhotoCredit credit={info.credit} />}
    </figure>
  )
}

export const PhotoCredit = ({ credit }: { credit: string }) => (
  <span className="absolute bottom-1 left-1 max-w-[65%] truncate rounded bg-black/55 px-1 text-[0.5625rem] text-white" title={t("Photo: {credit}", { credit })}>
    {credit}
  </span>
)
