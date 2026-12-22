import { useRef, useState } from "react"
import { nameOf, titleOf, type Library } from "@/lib/library"
import { t } from "@/lib/i18n"

/** The open itinerary's name. Double-click to change it: Enter or clicking away saves, Escape doesn't. */
export function ItineraryTitle({ library, isEmpty, onRename }: { library: Library; isEmpty: boolean; onRename: (name: string) => void }) {
  const [editing, setEditing] = useState(false)
  const cancelled = useRef(false)
  const title = titleOf(library, isEmpty)
  const name = nameOf(library)
  const invites = title !== name

  if (!editing) {
    return (
      <span
        className="min-w-0 cursor-text touch-manipulation truncate select-none"
        title={`${title}\n${t("Double-click to rename")}`}
        onDoubleClick={() => {
          cancelled.current = false
          setEditing(true)
        }}
      >
        {title}
      </span>
    )
  }
  return (
    <input
      autoFocus
      aria-label={t("Itinerary name")}
      maxLength={60}
      defaultValue={invites ? "" : name}
      placeholder={title}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => {
        const next = e.target.value.trim()
        if (!cancelled.current && next && next !== name) onRename(next)
        setEditing(false)
      }}
      onKeyDown={(e) => {
        // Enter also confirms a word while typing Japanese or Chinese.
        if (e.nativeEvent.isComposing) return
        if (e.key === "Escape") {
          e.stopPropagation() // or the sidebar closes on phones
          cancelled.current = true
        }
        if (e.key === "Escape" || e.key === "Enter") e.currentTarget.blur()
      }}
      // The same size as the title, so nothing moves.
      className="-mx-1 h-7 min-w-0 flex-1 rounded-md bg-background px-1 ring-2 ring-ring/50 outline-none placeholder:text-muted-foreground"
    />
  )
}
