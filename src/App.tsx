import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import type { Itineraries } from "@/components/advanced-menu"
import { AppSidebar, type View } from "@/components/app-sidebar"
import { CategoryDialog } from "@/components/category-dialog"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DayDialog } from "@/components/day-dialog"
import { DayStopsCarousel } from "@/components/day-stops-carousel"
import { CAROUSEL_HEIGHT } from "@/components/map-carousel"
import { APIProvider } from "@vis.gl/react-google-maps"
import { GoogleSearchPanel } from "@/components/google-search-panel"
import { OsmSearchPanel } from "@/components/osm-search-panel"
import { GoogleTravelMap } from "@/components/google-travel-map"
import { StayCarousel } from "@/components/stay-carousel"
import { TravelMap } from "@/components/travel-map"
import { NotesDialog } from "@/components/notes-dialog"
import { MapSidebarTrigger } from "@/components/map-sidebar-trigger"
import { MealDialog } from "@/components/meal-dialog"
import { isFoodCategory } from "@/lib/meals"
import { loadSidebarWidth } from "@/lib/sidebar-width"
import { GOOGLE_MAPS_API_KEY, useGoogle } from "@/lib/google"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { useStay } from "@/hooks/use-stay"
import { nextIsoDate } from "@/lib/geo"
import { createItinerary, deleteItinerary, LIBRARY_KEY, loadLibrary, renameItinerary, switchItinerary } from "@/lib/library"
import { nightsOf, type Stay } from "@/lib/stay"
import { saveItinerary, type Itinerary, type Look } from "@/lib/itinerary"
import { useTravelStore } from "@/lib/store"
import { CATEGORY_COLORS, type Candidate, type Category, type Day, type Place } from "@/lib/types"

type PendingSave = { candidate: Candidate; dayIds: string[] }

const FIRST_LOOK: Look = { view: "places", categoryFilter: "all", dayFilter: "all" }

export default function App() {
  const [library, setLibrary] = useState(loadLibrary)
  // Importing or changing itinerary swaps out all the saved data, so the planner starts over from it, like a fresh page load.
  const [session, setSession] = useState({ id: 0, look: FIRST_LOOK })
  const importItinerary = (itinerary: Itinerary) => {
    try {
      saveItinerary(itinerary)
    } catch {
      toast.error("Couldn't import", { description: "There isn't enough space in this browser." })
      return
    }
    setSession((s) => ({ id: s.id + 1, look: itinerary.display }))
    toast.success("Itinerary imported")
  }

  /** Runs a change of itinerary, then shows the one it opened. */
  const change = (run: () => ReturnType<typeof switchItinerary>, done: (name: string) => string) => {
    try {
      const { library, look } = run()
      setLibrary(library)
      setSession((s) => ({ id: s.id + 1, look }))
      toast.success(done(library.items.find((i) => i.id === library.currentId)!.name))
    } catch (e) {
      const full = e instanceof DOMException
      toast.error("Couldn't open the itinerary", { description: full ? "There isn't enough space in this browser." : (e as Error).message })
    }
  }

  const itineraries: Itineraries = {
    library,
    onImport: importItinerary,
    onSwitch: (id, current) => change(() => switchItinerary(id, current), (name) => `Opened “${name}”`),
    onCreate: (name, current) => change(() => createItinerary(name, current), () => `Created “${name}”`),
    onRename: (name) => setLibrary(renameItinerary(name)),
    onDelete: (current) => change(() => deleteItinerary(current), (name) => `Deleted. Opened “${name}”`),
  }

  // Another tab changed itinerary: follow it, or this tab would save its trip over the one now open.
  const currentId = library.currentId
  useEffect(() => {
    const follow = (e: StorageEvent) => {
      if (e.key !== LIBRARY_KEY) return
      const next = loadLibrary()
      setLibrary(next)
      if (next.currentId !== currentId) setSession((s) => ({ id: s.id + 1, look: FIRST_LOOK }))
    }
    addEventListener("storage", follow)
    return () => removeEventListener("storage", follow)
  }, [currentId])

  const app = (
    <>
      <Planner key={session.id} look={session.look} itineraries={itineraries} />
      <Toaster theme="light" position="bottom-right" />
    </>
  )
  return useGoogle ? (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} libraries={["places", "marker"]}>
      {app}
    </APIProvider>
  ) : (
    app
  )
}

function Planner({ look, itineraries }: { look: Look; itineraries: Itineraries }) {
  const store = useTravelStore()
  const stay = useStay(store)
  const [view, setView] = useState<View>(look.view)
  const [categoryFilter, setCategoryFilter] = useState(look.categoryFilter)
  const [dayFilter, setDayFilter] = useState(look.dayFilter)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [candidate, setCandidate] = useState<Candidate | null>(null)
  const [searchKey, setSearchKey] = useState(0)
  // SidebarResizer takes over the width from here; this only sets where it starts.
  const [sidebarStyle] = useState(() => ({ "--sidebar-width": `${loadSidebarWidth()}px` }) as React.CSSProperties)
  /** Place we're asking "which meal?" about. */
  const [mealPlaceId, setMealPlaceId] = useState<string | null>(null)
  const [notesPlaceId, setNotesPlaceId] = useState<string | null>(null)
  const notesPlace = store.places.find((p) => p.id === notesPlaceId)
  const mealPlace = store.places.find((p) => p.id === mealPlaceId)

  // Dialogs remount (via `session`) each time they open, so they start from fresh state.
  const [categoryDialog, setCategoryDialog] = useState<{
    open: boolean
    editing: Category | null
    pending: PendingSave | null
    session: number
  }>({ open: false, editing: null, pending: null, session: 0 })
  const [dayDialog, setDayDialog] = useState<{ open: boolean; editing: Day | null; session: number }>({
    open: false,
    editing: null,
    session: 0,
  })
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null)
  const [deletingDay, setDeletingDay] = useState<Day | null>(null)

  // Filters can point at something that was just deleted; fall back to "all".
  const activeCategory = store.categories.some((c) => c.id === categoryFilter) ? categoryFilter : "all"
  const activeDay = store.days.find((d) => d.id === dayFilter) ?? null

  // What the map shows depends on the tab: categories in Places, the focused day's route in Days.
  const { mapPlaces, route, stopNumbers, fitKey } = useMemo(() => {
    if (view === "days" && activeDay) {
      const byId = new Map(store.places.map((p) => [p.id, p]))
      const stops = activeDay.placeIds.map((id) => byId.get(id)).filter((p): p is Place => !!p)
      return {
        mapPlaces: stops,
        route: stops,
        stopNumbers: new Map(stops.map((p, i) => [p.id, i + 1])),
        fitKey: `day:${activeDay.id}:${stops.length}`,
      }
    }
    const places =
      view === "places" && activeCategory !== "all"
        ? store.places.filter((p) => p.categoryId === activeCategory)
        : store.places
    return { mapPlaces: places, route: undefined, stopNumbers: undefined, fitKey: `${view}:${activeCategory}` }
  }, [view, activeDay, activeCategory, store.places])

  const showCarousel = view === "days" && activeDay !== null && mapPlaces.length > 0

  const region = view === "stay" ? stay.region : null

  const unusedColor =
    CATEGORY_COLORS.find((c) => !store.categories.some((cat) => cat.color === c)) ?? CATEGORY_COLORS[0]

  const movePlace = (placeId: string, category: Category) => {
    store.updatePlace(placeId, { categoryId: category.id })
    if (isFoodCategory(category)) setMealPlaceId(placeId)
  }

  const savePlace = (
    c: Candidate,
    categoryId: string,
    dayIds: string[],
    category = store.categories.find((x) => x.id === categoryId),
  ) => {
    const place = store.addPlace(c, categoryId, dayIds)
    setCandidate(null)
    setSearchKey((k) => k + 1)
    // Make sure the new pin is visible on the map.
    if (view === "places" && activeCategory !== "all" && activeCategory !== categoryId) setCategoryFilter("all")
    if (view === "days" && activeDay && !dayIds.includes(activeDay.id)) setDayFilter("all")
    setSelectedId(place.id)
    if (isFoodCategory(category)) setMealPlaceId(place.id)
    const dayNames = store.days.filter((d) => dayIds.includes(d.id)).map((d) => d.name)
    toast.success(`Saved “${place.name}”`, {
      description: [category?.name, ...dayNames].filter(Boolean).join(" · ") || undefined,
    })
  }

  /** Saves a suggested hotel, and adds it to the end of each day that ends there. The map stays where it is. */
  const saveStay = ({ name, address, lat, lng, website }: Stay) => {
    const found: Candidate = { name, address, lat, lng, website }
    const nights = stay.region ? nightsOf(stay.region, store.places, store.days) : []
    const dayIds = nights.map((d) => d.id)
    const category = store.categories.find((c) => c.id === "stays")
    // The built-in "Places to Stay" can be deleted; then ask for a category instead.
    if (!category) {
      setCategoryDialog((d) => ({ open: true, editing: null, pending: { candidate: found, dayIds }, session: d.session + 1 }))
      return
    }
    const place = store.addPlace(found, category.id, dayIds)
    toast.success(`Added “${name}”`, {
      description: [category.name, ...nights.map((d) => d.name)].join(" · "),
      action: { label: "Undo", onClick: () => store.deletePlace(place.id) },
    })
  }

  const lastDay = store.days.at(-1)
  const Search = useGoogle ? GoogleSearchPanel : OsmSearchPanel
  const MapView = useGoogle ? GoogleTravelMap : TravelMap

  return (
    <TooltipProvider>
      <SidebarProvider
        style={sidebarStyle}
        className="data-resizing:cursor-col-resize data-resizing:[&_[data-slot=sidebar-container]]:transition-none data-resizing:[&_[data-slot=sidebar-gap]]:transition-none"
      >
        <AppSidebar
          store={store}
          stay={stay}
          onSaveStay={saveStay}
          view={view}
          onViewChange={(v) => {
            setView(v)
            setSelectedId(null)
          }}
          categoryFilter={activeCategory}
          onCategoryFilterChange={(f) => {
            setCategoryFilter(f)
            setSelectedId(null)
          }}
          dayFilter={activeDay?.id ?? "all"}
          onDayFilterChange={(f) => {
            setDayFilter(f)
            setSelectedId(null)
          }}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onMovePlace={movePlace}
          onEditNotes={setNotesPlaceId}
          onNewCategory={() => setCategoryDialog((d) => ({ open: true, editing: null, pending: null, session: d.session + 1 }))}
          onEditCategory={(c) =>
            setCategoryDialog((d) => ({ open: true, editing: c, pending: null, session: d.session + 1 }))
          }
          onDeleteCategory={setDeletingCategory}
          onNewDay={() => setDayDialog((d) => ({ open: true, editing: null, session: d.session + 1 }))}
          onEditDay={(day) => setDayDialog((d) => ({ open: true, editing: day, session: d.session + 1 }))}
          onDeleteDay={setDeletingDay}
          itineraries={itineraries}
        />
        <SidebarInset className="relative min-w-0 isolate h-svh overflow-hidden">
          <MapView
            places={mapPlaces}
            categories={store.categories}
            days={store.days}
            route={route}
            stopNumbers={stopNumbers}
            selectedId={selectedId}
            candidate={candidate}
            fitKey={fitKey}
            bottomInset={showCarousel || region ? CAROUSEL_HEIGHT : 0}
            region={region}
            stayId={stay.stayId}
            onSelectStay={(id) => {
              setSelectedId(null)
              stay.selectStay(id)
            }}
            onSelect={(id) => {
              setSelectedId(id)
              stay.selectStay(null)
            }}
          />
          {/* A place being added has the map to itself. */}
          {showCarousel && activeDay && !candidate && (
            <DayStopsCarousel
              day={activeDay}
              stops={mapPlaces}
              categories={store.categories}
              selectedId={selectedId}
              onSelect={setSelectedId}
            />
          )}
          {region && !candidate && (
            <StayCarousel
              region={region}
              stay={stay}
              places={store.places}
              category={store.categories.find((c) => c.id === "stays")}
              onSave={saveStay}
            />
          )}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] p-3">
            <MapSidebarTrigger />
            <div className="map-search">
              <Search
                key={searchKey}
                categories={store.categories}
                days={store.days}
                defaultDayIds={view === "days" && activeDay ? [activeDay.id] : []}
                candidate={candidate}
                onCandidateChange={setCandidate}
                onSave={savePlace}
                onNewCategory={(pending) => setCategoryDialog((d) => ({ open: true, editing: null, pending, session: d.session + 1 }))}
              />
            </div>
          </div>
        </SidebarInset>
      </SidebarProvider>

      <CategoryDialog
        key={`category-${categoryDialog.session}`}
        open={categoryDialog.open}
        onOpenChange={(open) => setCategoryDialog((d) => ({ ...d, open }))}
        initial={categoryDialog.editing}
        suggestedColor={unusedColor}
        onSubmit={(name, color) => {
          if (categoryDialog.editing) {
            store.updateCategory(categoryDialog.editing.id, { name, color })
            return
          }
          const created = store.addCategory(name, color)
          const pending = categoryDialog.pending
          if (pending) savePlace(pending.candidate, created.id, pending.dayIds, created)
          else toast.success(`Created “${name}”`)
        }}
      />

      {notesPlace && (
        <NotesDialog
          key={notesPlace.id}
          place={notesPlace}
          onSave={(notes) => store.updatePlace(notesPlace.id, { notes: notes || undefined })}
          onClose={() => setNotesPlaceId(null)}
        />
      )}

      {mealPlace && (
        <MealDialog
          key={mealPlace.id}
          place={mealPlace}
          onPick={(meal) => store.updatePlace(mealPlace.id, { meal })}
          onClose={() => setMealPlaceId(null)}
        />
      )}

      <DayDialog
        key={`day-${dayDialog.session}`}
        open={dayDialog.open}
        onOpenChange={(open) => setDayDialog((d) => ({ ...d, open }))}
        initial={dayDialog.editing}
        suggestedName={`Day ${store.days.length + 1}`}
        suggestedDate={lastDay ? nextIsoDate(lastDay.date) : ""}
        onSubmit={(name, date) => {
          if (dayDialog.editing) {
            store.updateDay(dayDialog.editing.id, { name, date })
            return
          }
          const day = store.addDay(name, date)
          setView("days")
          setDayFilter(day.id)
          setSelectedId(null)
        }}
      />

      <ConfirmDialog
        open={deletingCategory !== null}
        onOpenChange={(open) => !open && setDeletingCategory(null)}
        title={`Delete “${deletingCategory?.name}”?`}
        description={(() => {
          const n = store.places.filter((p) => p.categoryId === deletingCategory?.id).length
          return n > 0
            ? `This also removes the ${n} place${n === 1 ? "" : "s"} saved in it (and from any days). This can't be undone.`
            : "This category is empty. This can't be undone."
        })()}
        onConfirm={() => {
          if (!deletingCategory) return
          if (store.places.some((p) => p.id === selectedId && p.categoryId === deletingCategory.id)) setSelectedId(null)
          store.deleteCategory(deletingCategory.id)
        }}
      />

      <ConfirmDialog
        open={deletingDay !== null}
        onOpenChange={(open) => !open && setDeletingDay(null)}
        title={`Delete “${deletingDay?.name}”?`}
        description="The places on this day stay saved; only the day plan is removed."
        onConfirm={() => deletingDay && store.deleteDay(deletingDay.id)}
      />
    </TooltipProvider>
  )
}
