import { useEffect, useRef } from "react"
import { Loader2Icon } from "lucide-react"
import { t } from "@/lib/i18n"

/** Below the places Sky has put in a section so far, while it looks for the next one. */
export function BuildingRow({ count }: { count: number }) {
  const row = useRef<HTMLLIElement>(null)
  // A new section starts at the end of the list, which may be out of sight.
  useEffect(() => {
    // In braces, as newer browsers give back a promise, which React would take for a clean-up and crash.
    row.current?.scrollIntoView({ block: "nearest" })
  }, [count])
  return (
    <li ref={row} role="status" data-building className="flex items-center gap-2 px-2 py-2 text-xs text-muted-foreground">
      <Loader2Icon className="size-3.5 animate-spin text-sky-500" />
      {t("Finding places…")}
    </li>
  )
}

/** For a place that just came in. */
export const POP_IN = "animate-in fade-in-0 zoom-in-95 slide-in-from-top-1 duration-300 motion-reduce:animate-none"
