import { useState } from "react"
import { CalendarIcon, ChevronDownIcon, MinusIcon, PlusIcon, SlidersHorizontalIcon, UsersIcon } from "lucide-react"
import { DateRange } from "@/components/date-range"
import { ChipRows, FilterChip, Star } from "@/components/filter-chip"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Slider } from "@/components/ui/slider"
import type { StayState } from "@/hooks/use-stay"
import { formatDateRange } from "@/lib/geo"
import { clearFilters, countFilters, CURRENCIES, formatPrice, PERKS, RATINGS, SORTS, type StayFilters as Filters } from "@/lib/hotels"
import { count as counted, t, tr } from "@/lib/i18n"

const SEGMENT =
  "flex h-full items-center justify-center gap-1.5 px-2.5 text-xs font-medium tabular-nums outline-none transition-[background-color] duration-150 first:rounded-l-[7px] last:rounded-r-[7px] hover:bg-muted active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-muted [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"

const toggled = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item])

/** When, who and what kind of place, in one bar under the search box. */
export function StayFilters({ stay }: { stay: StayState }) {
  const { filters, setFilters, region, setDates } = stay
  const [datesOpen, setDatesOpen] = useState(false)
  if (!region) return null
  const set = (change: Partial<Filters>) => setFilters({ ...filters, ...change })
  const active = countFilters(filters)
  const { checkIn = "", checkOut = "" } = region

  return (
    <div className="px-3 pt-3 pb-1">
      <div role="group" aria-label={t("Dates, guests and filters")} className="flex h-8 divide-x divide-border rounded-lg border border-border bg-background pointer-coarse:h-10">
        <Popover open={datesOpen} onOpenChange={setDatesOpen}>
          <PopoverTrigger className={`${SEGMENT} min-w-0 flex-1`} aria-label={checkIn ? t("Dates: {dates}", { dates: formatDateRange(checkIn, checkOut) }) : t("Add Dates")}>
            <CalendarIcon />
            <span className="truncate">{checkIn ? formatDateRange(checkIn, checkOut) : t("Add Dates")}</span>
          </PopoverTrigger>
          <PopoverContent aria-label={t("Dates")}>
            <DateRange
              from={checkIn}
              to={checkOut}
              onChange={(from, to) => {
                setDates(from, to)
                setDatesOpen(false)
              }}
            />
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger className={SEGMENT} aria-label={t("Guests: {adults} adults, {rooms} rooms", { adults: filters.adults, rooms: filters.rooms })}>
            <UsersIcon />
            {filters.adults}
          </PopoverTrigger>
          <PopoverContent aria-label={t("Guests")} className="grid w-56 gap-2">
            <Stepper label={t("Adults")} value={filters.adults} max={8} onChange={(adults) => set({ adults, rooms: Math.min(filters.rooms, adults) })} />
            <Stepper label={t("Rooms")} value={filters.rooms} max={Math.min(6, filters.adults)} onChange={(rooms) => set({ rooms })} />
          </PopoverContent>
        </Popover>

        <Popover>
          <PopoverTrigger className={SEGMENT} aria-label={active ? t("Filters, {n} on", { n: active }) : t("Filters")}>
            <SlidersHorizontalIcon />
            {active > 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-primary text-[0.625rem] text-primary-foreground">{active}</span>
            )}
          </PopoverTrigger>
          <PopoverContent aria-label={t("Filters")} className="flex w-80 flex-col overflow-hidden p-0">
            <FilterPanel stay={stay} set={set} active={active} />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  )
}

function FilterPanel({ stay, set, active }: { stay: StayState; set: (change: Partial<Filters>) => void; active: number }) {
  const { filters, setFilters, hotels, region } = stay
  const [cleared, setCleared] = useState(0)
  const count = region?.stays.length ?? 0
  return (
    <>
      <div className="grid min-h-0 gap-5 overflow-y-auto p-4">
        {/* It keeps its own handles, so it starts over when something else changes the price. */}
        <PriceRange key={`${filters.currency} ${cleared}`} filters={filters} set={set} />
        <Chips label={t("Guest Rating")}>
          {RATINGS.map(([value, name]) => (
            <FilterChip key={value} active={filters.rating === value} onClick={() => set({ rating: value })}>
              {tr(name)}
            </FilterChip>
          ))}
        </Chips>
        <Chips label={t("Hotel Stars")}>
          {[2, 3, 4, 5].map((n) => (
            <FilterChip key={n} active={filters.stars.includes(n)} onClick={() => set({ stars: toggled(filters.stars, n) })}>
              {n} <Star />
            </FilterChip>
          ))}
        </Chips>
        <Chips label={t("Must Have")}>
          {PERKS.map(([id, name]) => (
            <FilterChip key={id} active={filters.perks.includes(id)} onClick={() => set({ perks: toggled(filters.perks, id) })}>
              {tr(name)}
            </FilterChip>
          ))}
        </Chips>
      </div>
      <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
        <span role="status" className="tabular-nums">
          {hotels === "loading" ? t("Finding prices…") : hotels === "ready" ? counted(count, "stay") : hotels === "empty" ? t("No matches") : ""}
        </span>
        <Button
          size="sm"
          variant="ghost"
          disabled={active === 0}
          onClick={() => {
            setFilters(clearFilters(filters))
            setCleared(cleared + 1)
          }}
        >
          {t("Clear All")}
        </Button>
      </div>
    </>
  )
}

function PriceRange({ filters, set }: { filters: Filters; set: (change: Partial<Filters>) => void }) {
  // Follows the handles; the search waits until one is let go.
  const [[from, to], setPrice] = useState(filters.price)
  const { max, step } = CURRENCIES[filters.currency]
  const show = (n: number) => formatPrice(n, filters.currency)
  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium">{t("Price A Night")}</span>
        <Picker label={t("Currency")} value={filters.currency} options={Object.keys(CURRENCIES).map((c) => [c, c])} onChange={(currency) => set({ currency, price: [0, CURRENCIES[currency].max] })} />
      </div>
      <span className="text-lg leading-none font-semibold tracking-tight tabular-nums">
        {from === 0 && to === max ? t("Any Price") : to === max ? t("{price} or more", { price: show(from) }) : from === 0 ? t("Up to {price}", { price: show(to) }) : `${show(from)} – ${show(to)}`}
      </span>
      <Slider
        labels={[t("Lowest Price"), t("Highest Price")]}
        min={0}
        max={max}
        step={step}
        minStepsBetweenValues={2}
        value={[from, to]}
        onValueChange={(v) => setPrice([v[0], v[1]])}
        onValueCommitted={(v) => set({ price: [v[0], v[1]] })}
      />
    </div>
  )
}

/** A quiet text button that opens a short list of choices. */
function Picker({ label, value, options, onChange }: { label: string; value: string; options: string[][]; onChange: (value: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button size="xs" variant="ghost" className="-mr-2 shrink-0 font-normal text-muted-foreground pointer-coarse:h-9" aria-label={`${label}: ${options.find(([id]) => id === value)?.[1]}`} />}
      >
        {options.find(([id]) => id === value)?.[1]}
        <ChevronDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-36">
        <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(String(v))}>
          {options.map(([id, name]) => (
            <DropdownMenuRadioItem key={id} value={id} closeOnClick>
              {name}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function StaySort({ stay: { filters, setFilters } }: { stay: StayState }) {
  return <Picker label={t("Sort By")} value={filters.sort} options={Object.entries(SORTS).map(([id, name]) => [id, tr(name)])} onChange={(sort) => setFilters({ ...filters, sort: sort as Filters["sort"] })} />
}

const Chips = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-2">
    <span className="text-xs font-medium">{label}</span>
    <ChipRows label={label}>{children}</ChipRows>
  </div>
)

function Stepper({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between" role="group" aria-label={label}>
      <span>{label}</span>
      <span className="flex items-center gap-1">
        <Button size="icon-sm" variant="outline" className="rounded-full after:inset-x-0" aria-label={t("Fewer {what}", { what: label.toLowerCase() })} disabled={value <= 1} onClick={() => onChange(value - 1)}>
          <MinusIcon />
        </Button>
        <span className="w-7 text-center tabular-nums" aria-live="polite">
          {value}
        </span>
        <Button size="icon-sm" variant="outline" className="rounded-full after:inset-x-0" aria-label={t("More {what}", { what: label.toLowerCase() })} disabled={value >= max} onClick={() => onChange(value + 1)}>
          <PlusIcon />
        </Button>
      </span>
    </div>
  )
}
