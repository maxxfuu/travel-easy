import { useEffect, useRef, useState } from "react"
import { ArrowLeftIcon, Loader2Icon, MapPinIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SidebarInput } from "@/components/ui/sidebar"
import { CandidatePhoto } from "@/components/candidate-photo"
import { parseCoordinates, searchLocations } from "@/lib/geo"
import type { Suggestion } from "@/lib/google-search"
import type { Candidate, Category, Day } from "@/lib/types"
import { cn } from "@/lib/utils"
import { msg, t, tr } from "@/lib/i18n"

/** Live search-as-you-type source. */
export type SuggestFn = (query: string, signal?: AbortSignal) => Promise<Suggestion[]>

/** What drops down from the search box, over the map. */
const PANEL =
  "absolute inset-x-0 top-full mt-2 max-h-[calc(100svh-6rem)] overflow-y-auto overscroll-contain rounded-xl border border-border bg-background shadow-lg"

const TYPING_DELAY_MS = 250

/** Coordinates and links resolve exactly from the text itself, without a name search. */
const isDirect = (q: string) => parseCoordinates(q) !== null || /^https?:\/\//i.test(q.trim())

export function SearchPanel({
  categories,
  days,
  defaultDayIds,
  candidate,
  onCandidateChange,
  onSave,
  onNewCategory,
  suggest,
  source,
}: {
  categories: Category[]
  days: Day[]
  /** Days pre-ticked in "Add to day" (the day currently shown, if any). */
  defaultDayIds: string[]
  candidate: Candidate | null
  onCandidateChange: (c: Candidate | null) => void
  onSave: (c: Candidate, categoryId: string, dayIds: string[]) => void
  /** Opens the new-category dialog; the candidate is saved into whatever gets created. */
  onNewCategory: (pending: { candidate: Candidate; dayIds: string[] }) => void
  suggest: SuggestFn
  /** With "osm", Enter runs a deeper search and lets the user choose instead of taking the top match. */
  source: "google" | "osm"
}) {
  const [dayIds, setDayIds] = useState<string[]>(defaultDayIds)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<Suggestion[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [draftName, setDraftName] = useState("")
  /** Whether the results are showing; using the map puts them away until the box is used again. */
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onPress = (e: PointerEvent) => !rootRef.current?.contains(e.target as Node) && setOpen(false)
    // Capturing, because the map keeps presses to itself.
    window.addEventListener("pointerdown", onPress, true)
    return () => window.removeEventListener("pointerdown", onPress, true)
  }, [])
  const abortRef = useRef<AbortController | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  /** Starts a new request and cancels/ignores any earlier one. */
  const begin = () => {
    abortRef.current?.abort()
    if (timerRef.current) clearTimeout(timerRef.current)
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setLoading(true)
    setError(null)
    setOpen(true)
    return ctrl
  }

  const pick = async (s: Suggestion) => {
    const ctrl = begin()
    try {
      const c = await s.resolve()
      if (ctrl.signal.aborted) return
      setDraftName(c.name)
      onCandidateChange(c)
    } catch (e) {
      if (!ctrl.signal.aborted) setError((e as Error).message || msg("Couldn't load that place"))
    } finally {
      if (abortRef.current === ctrl) setLoading(false)
    }
  }

  const find = async (q: string, { autoPick, deep = false }: { autoPick: boolean; deep?: boolean }) => {
    if (!q.trim()) return
    const ctrl = begin()
    onCandidateChange(null)
    try {
      const found =
        !deep && !isDirect(q) ? await suggest(q, ctrl.signal) : await searchLocations(q, ctrl.signal)
      if (ctrl.signal.aborted) return
      setResults(found)
      if (found.length === 0) {
        setError(
          source === "google" || deep
            ? msg("No matches. Try adding the city, or paste a Google Maps link.")
            : msg("No matches yet. Press Enter to search deeper."),
        )
      } else if (autoPick || isDirect(q)) {
        if (abortRef.current === ctrl) setLoading(false)
        await pick(found[0])
        return
      }
    } catch (e) {
      if (ctrl.signal.aborted || (e as Error).name === "AbortError") return
      setError((e as Error).message || msg("Search failed"))
      setResults(null)
    } finally {
      if (abortRef.current === ctrl) setLoading(false)
    }
  }

  const onType = (value: string) => {
    setQuery(value)
    if (timerRef.current) clearTimeout(timerRef.current)
    if (!value.trim()) {
      abortRef.current?.abort()
      setResults(null)
      setError(null)
      setLoading(false)
      return
    }
    // Links and coordinates wait for Enter / paste; names search as you type.
    if (isDirect(value)) return
    timerRef.current = setTimeout(() => find(value, { autoPick: false }), TYPING_DELAY_MS)
  }

  const submit = () => {
    // Enter picks the top suggestion when they're already showing.
    if (source === "osm" && !isDirect(query)) find(query, { autoPick: false, deep: true })
    else if (results && results.length > 0 && !candidate && !isDirect(query)) pick(results[0])
    else find(query, { autoPick: true })
  }

  const reset = () => {
    abortRef.current?.abort()
    if (timerRef.current) clearTimeout(timerRef.current)
    setQuery("")
    setResults(null)
    setError(null)
    setLoading(false)
    onCandidateChange(null)
  }

  const save = (categoryId: string) => {
    if (!candidate) return
    onSave({ ...candidate, name: draftName.trim() || candidate.name }, categoryId, dayIds)
    reset()
  }

  return (
    <div
      ref={rootRef}
      className="pointer-events-auto @container relative"
      onKeyDown={(e) => {
        if (e.key !== "Escape") return
        if (candidate) reset()
        else setOpen(false)
      }}
    >
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-muted-foreground" />
        <SidebarInput
          value={query}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => onType(e.target.value)}
          onPaste={(e) => {
            // Search straight away when a place, address or Maps link is pasted.
            const pasted = e.clipboardData.getData("text")
            if (!pasted.trim()) return
            e.preventDefault()
            setQuery(pasted.trim())
            find(pasted, { autoPick: false, deep: source === "osm" })
          }}
          placeholder={t("Search places or paste a Maps link")}
          className="h-12 rounded-xl border-border pr-11 pl-11 shadow-md md:text-[15px]"
          aria-label={t("Search for a location")}
        />
        {loading ? (
          <Loader2Icon className="absolute top-1/2 right-3.5 size-5 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : (
          (query || results) && (
            <button
              type="button"
              onClick={reset}
              aria-label={t("Clear search")}
              className="absolute top-1/2 right-3 -translate-y-1/2 rounded p-0.5 after:absolute after:-inset-2 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-5" />
            </button>
          )
        )}
      </form>

      {error && open && <p className={cn(PANEL, "px-3 py-2 text-xs text-destructive")}>{tr(error)}</p>}

      {candidate ? (
        <div
          className={cn(
            PANEL,
            "flex flex-col gap-3 p-3 transition-[opacity,translate] duration-200 ease-out starting:-translate-y-1 starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-y-0 @md:flex-row",
          )}
        >
          <CandidatePhoto candidate={candidate} />
          <div className="grid min-w-0 flex-1 content-start gap-3">
          <div className="flex items-start gap-2">
            {results && results.length > 1 && (
              <Button
                variant="ghost"
                size="icon-xs"
                className="-ml-1 shrink-0"
                aria-label={t("Back to results")}
                onClick={() => onCandidateChange(null)}
              >
                <ArrowLeftIcon />
              </Button>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                aria-label={t("Place name")}
                className="w-full rounded bg-transparent text-sm font-medium outline-none focus:ring-1 focus:ring-ring"
              />
              <p className="line-clamp-2 text-xs text-muted-foreground">{candidate.address}</p>
            </div>
          </div>
          {days.length > 0 && (
            <div className="grid gap-1.5">
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                {t("Add to day")} <span className="normal-case">{t("(optional)")}</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {days.map((d) => {
                  const on = dayIds.includes(d.id)
                  return (
                    <button
                      key={d.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setDayIds((ids) => (on ? ids.filter((x) => x !== d.id) : [...ids, d.id]))}
                      className={cn(
                        "h-6 rounded-full border px-2 text-xs pointer-coarse:h-8 pointer-coarse:px-3 transition-[color,background-color,border-color,scale] duration-150 active:scale-[0.97] motion-reduce:active:scale-100",
                        on
                          ? "border-transparent bg-[#ea4335] text-white"
                          : "border-sidebar-border bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {d.name}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
          <div className="grid gap-1.5">
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">{t("Save to category")}</span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <Button key={c.id} size="sm" variant="outline" onClick={() => save(c.id)}>
                  <span className="size-2 shrink-0 rounded-full" style={{ background: c.color }} />
                  {c.name}
                </Button>
              ))}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onNewCategory({ candidate: { ...candidate, name: draftName.trim() || candidate.name }, dayIds })}
              >
                <PlusIcon />
                {t("New")}
              </Button>
            </div>
          </div>
          </div>
        </div>
      ) : (
        open &&
        results &&
        results.length > 0 && (
          <ul className={cn(PANEL, "grid grid-cols-1 gap-0.5 p-1")}>
            {results.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => pick(r)}
                  className="flex w-full items-start gap-2 rounded-md p-2 text-left hover:bg-sidebar-accent"
                >
                  <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{r.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{r.address}</span>
                  </span>
                </button>
              </li>
            ))}
            {source !== "google" && (
              <li className="px-2 pt-1 pb-0.5 text-right text-[10px] text-muted-foreground">{t("Enter to search deeper")}</li>
            )}
          </ul>
        )
      )}
    </div>
  )
}
