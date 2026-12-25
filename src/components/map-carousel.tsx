import { useEffect, useRef, useState } from "react"
import { ChevronLeftIcon, ChevronRightIcon, MapPinIcon } from "lucide-react"
import { CHAT_BUTTON_HEIGHT } from "@/components/chat-button"
import { Button } from "@/components/ui/button"
import { PhotoCredit } from "@/components/candidate-photo"
import { isHotkey } from "@/lib/hotkeys"
import { skipMotion } from "@/lib/motion"
import { referrerFor } from "@/lib/google-photos"
import { mapPreviewTile } from "@/lib/place-info"
import { cn } from "@/lib/utils"

/** Card height + padding, above the chat button; the map keeps pins clear of this strip. */
export const CAROUSEL_HEIGHT = 306 + CHAT_BUTTON_HEIGHT + 8

/** Small label or button laid over a card's photo. */
export const PHOTO_CHIP = "rounded-full bg-black/65 px-2 py-0.5 text-[0.6875rem] font-medium text-white"

/** Cards docked to the bottom of the map, under a pill that names them and steps through. */
export function MapCarousel({
  title,
  date,
  status,
  activeIndex,
  previous,
  next,
  onArrow,
  children,
}: {
  title: string
  date?: string
  status: string
  /** The card to keep in view, or -1. */
  activeIndex: number
  previous: { label: string; onClick?: () => void }
  next: { label: string; text?: string; onClick?: () => void }
  /** The keys for the previous and next stop. */
  onArrow: (delta: number) => void
  children: React.ReactNode
}) {
  const scrollerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (activeIndex < 0) return
    const card = scrollerRef.current?.querySelector<HTMLElement>(`[data-card-index="${activeIndex}"]`)
    card?.scrollIntoView({ behavior: skipMotion() ? "instant" : "smooth", inline: "center", block: "nearest" })
  }, [activeIndex])

  return (
    <div
      className="pointer-events-none absolute inset-x-0 bottom-0 z-[1000] flex flex-col gap-2 px-3 pb-10.5 transition-[opacity,translate] duration-250 ease-out starting:translate-y-4 starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-y-0"
      onKeyDown={(e) => {
        if (isHotkey("next", e.nativeEvent)) onArrow(1)
        if (isHotkey("previous", e.nativeEvent)) onArrow(-1)
      }}
    >
      <div className="pointer-events-auto flex items-center gap-2 self-center rounded-full border border-border bg-background/95 py-1 pr-1 pl-3 shadow-md backdrop-blur">
        <span className="text-sm font-medium">{title}</span>
        {date && <span className="text-xs text-muted-foreground">{date}</span>}
        <span className="text-xs text-muted-foreground tabular-nums">· {status}</span>
        <div className="flex gap-0.5">
          <Button size="icon-sm" variant="ghost" className="rounded-full after:inset-x-0" aria-label={previous.label} disabled={!previous.onClick} onClick={previous.onClick}>
            <ChevronLeftIcon />
          </Button>
          <Button
            size={next.text ? "sm" : "icon-sm"}
            className="rounded-full after:inset-x-0 bg-[#1a73e8] text-white hover:bg-[#1765cc]"
            aria-label={next.label}
            disabled={!next.onClick}
            onClick={next.onClick}
          >
            {next.text}
            <ChevronRightIcon />
          </Button>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="pointer-events-auto mx-auto flex max-w-full snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-1 [scrollbar-width:none]"
      >
        {children}
      </div>
    </div>
  )
}

export type CardPhoto = { image: string; credit?: string; alt?: string; /** Shown top right, e.g. "Example photo". */ label?: string }

/** A photo card for the carousel. Links and buttons go in `overlay`, because they can't sit inside the card's own button. */
export function PhotoCard({
  index,
  active = false,
  at,
  photo,
  loading,
  badge,
  badgeColor = "#ea4335",
  corner,
  title,
  rating,
  meta,
  metaColor,
  highlight,
  description,
  overlay,
  onClick,
  href,
}: {
  index: number
  active?: boolean
  /** Where it is: the map around it stands in for a missing photo. */
  at: { lat: number; lng: number }
  photo?: CardPhoto | null
  loading: boolean
  badge?: React.ReactNode
  badgeColor?: string
  corner?: string | null
  title: string
  rating?: React.ReactNode
  meta?: string
  metaColor?: string
  highlight?: React.ReactNode
  description?: React.ReactNode
  overlay?: React.ReactNode
  onClick?: () => void
  /** Makes the card a link to another site instead. */
  href?: string
}) {
  const [brokenImage, setBrokenImage] = useState<string | null>(null)
  const shown = photo && photo.image !== brokenImage ? photo : null
  const className = cn(
    "group flex w-full flex-col overflow-hidden rounded-xl border bg-background text-left shadow-lg transition-[border-color,box-shadow] duration-150",
    active ? "border-[#1a73e8] ring-2 ring-[#1a73e8]/30" : "border-border",
  )
  const content = (
    <>
      <div className="relative h-32 w-full shrink-0 overflow-hidden bg-muted">
        {loading ? (
          <div className="size-full animate-pulse bg-muted" />
        ) : shown ? (
          <>
            <img
              src={shown.image}
              alt={shown.alt ?? ""}
              loading="lazy"
              referrerPolicy={referrerFor(shown.image)}
              onError={() => setBrokenImage(shown.image)}
              className="size-full object-cover"
            />
            {shown.label && <span className={cn(PHOTO_CHIP, "absolute top-2 right-2")}>{shown.label}</span>}
            {shown.credit && <PhotoCredit credit={shown.credit} />}
          </>
        ) : (
          <>
            {/* No photo found: show the map around the place instead. */}
            <img src={mapPreviewTile(at.lat, at.lng)} alt="" loading="lazy" className="size-full scale-150 object-cover" />
            <MapPinIcon className="absolute top-1/2 left-1/2 size-7 -translate-x-1/2 -translate-y-full fill-[#ea4335] text-[#b31412]" />
          </>
        )}
        {badge !== undefined && (
          <span
            className="absolute top-2 left-2 flex size-7 items-center justify-center rounded-full text-xs font-bold text-white shadow-md ring-2 ring-white tabular-nums"
            style={{ background: badgeColor }}
          >
            {badge}
          </span>
        )}
        {corner && <span className={cn(PHOTO_CHIP, "absolute right-2 bottom-2 tabular-nums")}>{corner}</span>}
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 p-3">
        <span className="truncate text-sm font-semibold">{title}</span>
        {rating}
        <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
          {metaColor && <span className="size-2 shrink-0 rounded-full" style={{ background: metaColor }} />}
          <span className="truncate">{meta}</span>
        </span>
        {highlight}
        <p className="line-clamp-2 text-xs leading-snug text-foreground/80">{description}</p>
      </div>
    </>
  )
  return (
    <div
      data-card-index={index}
      className={cn(
        "relative flex w-72 shrink-0 snap-center transition-[translate,scale] duration-200 ease-out in-data-arrow-keys:transition-none has-[[data-card]:active]:scale-[0.98] motion-reduce:transition-none motion-reduce:has-[[data-card]:active]:scale-100",
        active ? "-translate-y-1" : "hover:-translate-y-0.5",
      )}
    >
      {href ? (
        <a data-card href={href} target="_blank" rel="noreferrer" className={className}>
          {content}
        </a>
      ) : (
        <button data-card type="button" aria-current={active ? "step" : undefined} onClick={onClick} className={className}>
          {content}
        </button>
      )}
      {overlay}
    </div>
  )
}
