import { GeoapifyCredit } from "@/components/geoapify-credit"
import { useGeoapify } from "@/lib/geoapify"
import { useRef, useState } from "react"
import { ArrowLeftIcon, Loader2Icon, MapPinIcon, PlusIcon, SearchIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SidebarInput } from "@/components/ui/sidebar"
import { CandidatePhoto } from "@/components/candidate-photo"
import { parseCoordinates, searchLocations } from "@/lib/geo"
import type { Suggestion } from "@/lib/google-search"
import type { Candidate, Category, Day } from "@/lib/types"
import { cn } from "@/lib/utils"

/** Live search-as-you-type source. */
export type SuggestFn = (query: string, signal?: AbortSignal) => Promise<Suggestion[]>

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
      if (!ctrl.signal.aborted) setError((e as Error).message || "Couldn't load that place")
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
            ? "No matches. Try adding the city, or paste a Google Maps link."
            : "No matches yet. Press Enter to search deeper.",
        )
      } else if (autoPick || isDirect(q)) {
        if (abortRef.current === ctrl) setLoading(false)
        await pick(found[0])
        return
      }
    } catch (e) {
      if (ctrl.signal.aborted || (e as Error).name === "AbortError") return
      setError((e as Error).message || "Search failed")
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
    <div className="grid grid-cols-1 gap-2">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <SidebarInput
          value={query}
          onChange={(e) => onType(e.target.value)}
          onPaste={(e) => {
            // Search straight away when a place, address or Maps link is pasted.
            const pasted = e.clipboardData.getData("text")
            if (!pasted.trim()) return
            e.preventDefault()
            setQuery(pasted.trim())
            find(pasted, { autoPick: false, deep: source === "osm" })
          }}
          placeholder="Search places or paste a Maps link"
          className="h-9 pr-8 pl-8"
          aria-label="Search for a location"
        />
        {loading ? (
          <Loader2Icon className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" />
        ) : (
          (query || results) && (
            <button
              type="button"
              onClick={reset}
              aria-label="Clear search"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-4" />
            </button>
          )
        )}
      </form>

      {error && <p className="px-1 text-xs text-destructive">{error}</p>}

      {candidate ? (
        <div className="grid gap-3 rounded-lg border border-sidebar-border bg-background p-3 shadow-sm transition-[opacity,translate] duration-200 ease-out starting:translate-y-1 starting:opacity-0 motion-reduce:transition-opacity motion-reduce:starting:translate-y-0">
          <CandidatePhoto candidate={candidate} />
          <div className="flex items-start gap-2">
            {results && results.length > 1 && (
              <Button
                variant="ghost"
                size="icon-xs"
                className="-ml-1 shrink-0"
                aria-label="Back to results"
                onClick={() => onCandidateChange(null)}
              >
                <ArrowLeftIcon />
              </Button>
            )}
            <div className="min-w-0 flex-1 space-y-1">
              <input
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                aria-label="Place name"
                className="w-full rounded bg-transparent text-sm font-medium outline-none focus:ring-1 focus:ring-ring"
              />
              <p className="line-clamp-2 text-xs text-muted-foreground">{candidate.address}</p>
            </div>
          </div>
          {days.length > 0 && (
            <div className="grid gap-1.5">
              <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
                Add to day <span className="normal-case">(optional)</span>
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
            <span className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Save to category</span>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((c) => (
                <Button key={c.id} size="sm" variant="outline" onClick={() => save(c.id)}>
                  <span className="size-2 rounded-full" style={{ background: c.color }} />
                  {c.name}
                </Button>
              ))}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onNewCategory({ candidate: { ...candidate, name: draftName.trim() || candidate.name }, dayIds })}
              >
                <PlusIcon />
                New
              </Button>
            </div>
          </div>
        </div>
      ) : (
        results &&
        results.length > 0 && (
          <ul className="grid grid-cols-1 gap-0.5 rounded-lg border border-sidebar-border bg-background p-1">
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
            <li className="px-2 pt-1 pb-0.5 text-right text-[10px] text-muted-foreground">
              {source === "google" ? (
                "Results from Google"
              ) : (
                <>
                  {useGeoapify && <GeoapifyCredit />}© OpenStreetMap · Enter to search deeper
                </>
              )}
            </li>
          </ul>
        )
      )}
    </div>
  )
}
