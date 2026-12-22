import { BikeIcon, CoffeeIcon, FootprintsIcon, LinkIcon, MapPinIcon, MoonIcon, SearchIcon, StickyNoteIcon, SunIcon, TrainFrontIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { typed, useLoop } from "./loop"
import { Caret, Cursor, Dot, Dragged, FADE, Fit, MapArt, PANEL, PICKED, Pin, PlayButton, RouteLine, Spinner, Status, Sub, Time } from "./parts"

const W = 508
const H = 280

function Feature({ title, text, length, still, label, children }: { title: string; text: string; length: number; still: number; label: string; children: (t: number) => React.ReactNode }) {
  const { ref, t, playing, toggle } = useLoop(length, still)
  return (
    <Card className="h-full gap-5 pt-0 pb-5 [--card-spacing:--spacing(5)]" ref={ref}>
      <Fit width={W} height={H} label={label}>
        <div className="absolute inset-0 bg-muted/60">{children(t)}</div>
      </Fit>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription className="mt-0.5 text-[13px]/5">{text}</CardDescription>
        <CardAction>
          <PlayButton className="text-muted-foreground" playing={playing} onClick={toggle} what={`“${title}” animation`} />
        </CardAction>
      </CardHeader>
    </Card>
  )
}

const Tile = ({ Icon }: { Icon: typeof SearchIcon }) => (
  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
    <Icon className="size-4" />
  </span>
)

const QUERIES = [
  { text: "nishiki market", Icon: SearchIcon, name: "Nishiki Market", detail: "Food market · Kyoto, Japan" },
  { text: "34.9949, 135.7850", Icon: MapPinIcon, name: "Kiyomizu-dera", detail: "From coordinates" },
  { text: "maps.google.com/…/Fushimi+Inari", Icon: LinkIcon, name: "Fushimi Inari", detail: "From a Google Maps link" },
]

export function FindCard() {
  return (
    <Feature
      title="Search or paste"
      text="A name, address, coordinates or Google Maps link."
      label="A name, coordinates and a map link each turning into a place"
      length={9600}
      still={2600}
    >
      {(t) => {
        const q = QUERIES[Math.floor(t / 3200)]
        const s = t % 3200
        // Names are typed; the other two arrive in one go, as a paste does.
        const text = t < 3200 ? typed(q.text, s, 300, 65) : s > 450 ? q.text : ""
        const done = s > (t < 3200 ? 1500 : 800) && s < 3000
        return (
          <div className={cn("absolute top-[76px] left-[49px] h-[127px] w-[410px] rounded-xl", PANEL)}>
            <div className="flex h-[50px] items-center border-b px-4 text-[15px]">
              <SearchIcon className="mr-2.5 size-4 text-muted-foreground" />
              {text}
              <Caret />
              {!text && <span className="text-muted-foreground">Search places</span>}
            </div>
            <div data-show={done || undefined} className={cn("m-2 flex items-center gap-3 rounded-lg p-2.5", PICKED, FADE)}>
              <Tile Icon={q.Icon} />
              <span className="font-semibold">
                {q.name}
                <Sub>{q.detail}</Sub>
              </span>
              <Badge className="ml-auto">Add</Badge>
            </div>
          </div>
        )
      }}
    </Feature>
  )
}

const CHIP = "block rounded-lg bg-background px-3 py-2 font-medium shadow-xs ring-1 ring-foreground/10"
const BIN = "flex min-h-[196px] flex-col gap-2 rounded-xl p-3 outline-2 -outline-offset-2 outline-dotted outline-foreground/10 transition-colors"

export function SortCard() {
  return (
    <Feature
      title="Sort by dragging"
      text="Sights, stays, restaurants, or your own categories."
      label="A restaurant being dragged into Places to Eat"
      length={5200}
      still={4000}
    >
      {(t) => {
        const held = t > 900 && t < 2600
        const over = t > 1100
        const moved = t >= 2600 && t < 5000
        return (
          <>
            <div className="absolute inset-x-[38px] top-[42px] grid grid-cols-2 gap-7">
              <div className={BIN}>
                <span className="flex h-6 items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Dot color="#3b82f6" /> Destinations
                </span>
                <span className={CHIP}>Kiyomizu-dera</span>
                <span className={cn(CHIP, "transition-opacity duration-150", (held || moved) && "opacity-40")}>Ramen Sen</span>
                <span className={CHIP}>Fushimi Inari</span>
              </div>
              <div className={cn(BIN, held && "outline-foreground/25", held && t > 1700 && "bg-foreground/5 outline-foreground/80")}>
                <span className="flex h-6 items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Dot color="#10b981" /> Places to Eat
                </span>
                <span className={CHIP}>Nishiki Market</span>
                <span data-show={moved || undefined} className={cn(CHIP, FADE)}>
                  Ramen Sen
                </span>
              </div>
            </div>
            <Dragged x={over ? 280 : 50} y={127} show={held} className="w-[178px] px-3 py-2 font-medium">
              Ramen Sen
            </Dragged>
            <Cursor x={t < 300 ? 230 : over ? 372 : 142} y={t < 300 ? 250 : 144} down={held} />
          </>
        )
      }}
    </Feature>
  )
}

export function RouteCard() {
  return (
    <Feature title="Best route" text="One click finds the order with the least travel." label="Three stops being connected by a route" length={5600} still={4000}>
      {(t) => {
        const on = t > 1500 && t < 5300
        return (
          <>
            <MapArt />
            <RouteLine id="card-route" d="M96 206C150 182 190 98 262 100S350 202 420 168" width={W} height={H} show={on} />
            <Pin x={96} y={206} label={on ? 1 : 2} />
            <Pin x={262} y={100} label={on ? 2 : 3} />
            <Pin x={420} y={168} label={on ? 3 : 1} />
            <Status show={t > 300 && t < 5300}>
              {on ? (
                <>
                  <b className="font-semibold text-foreground">38 min of travel</b> down from 1 h 05
                </>
              ) : (
                <>
                  <Spinner /> Finding the best route…
                </>
              )}
            </Status>
          </>
        )
      }}
    </Feature>
  )
}

const WAYS = [
  { Icon: TrainFrontIcon, name: "JR Nara Line", detail: "To Inari, then walk 3 min", min: 12 },
  { Icon: BikeIcon, name: "Bike", detail: "Rental or shared", min: 19 },
  { Icon: FootprintsIcon, name: "Walk", detail: "About 3 km", min: 42 },
]

export function WaysCard() {
  return (
    <Feature title="Every way there" text="Trains, subways, buses, bikes and walking, timed." label="Train, bike and walking times between two places" length={6000} still={4000}>
      {(t) => (
        <div className={cn("absolute top-[36px] left-[49px] w-[410px] rounded-xl p-2", PANEL)}>
          <b className="block px-2.5 py-2 font-semibold">Kyoto Station to Fushimi Inari</b>
          {WAYS.map(({ Icon, name, detail, min }, i) => {
            const on = t > 400 + i * 200 && t < 5700
            const best = i === 0 && t > 1900
            return (
              <div key={name} data-show={on || undefined} className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2", FADE, best && PICKED)}>
                <Tile Icon={Icon} />
                <span className="w-40 font-semibold">
                  {name}
                  <Sub>{detail}</Sub>
                </span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-foreground/10">
                  <span
                    className={cn(
                      "block h-full origin-left rounded-full bg-foreground/35 transition-[transform,background-color] duration-500 ease-out motion-reduce:transition-none",
                      best && "bg-primary",
                    )}
                    style={{ transform: `scaleX(${on ? min / 42 : 0})` }}
                  />
                </span>
                <Time className="w-10 text-right">{min} min</Time>
              </div>
            )
          })}
        </div>
      )}
    </Feature>
  )
}

const MEALS = [
  { Icon: CoffeeIcon, meal: "Breakfast", name: "Salmon House", why: "Grilled fish suits breakfast in Japan", at: "8:00" },
  { Icon: SunIcon, meal: "Lunch", name: "Nishiki Market", why: "Busiest around midday", at: "12:15" },
  { Icon: MoonIcon, meal: "Dinner", name: "Wagyu Hokusai", why: "Opens in the evening", at: "18:30" },
]

export function MealsCard() {
  return (
    <Feature title="Meals on time" text="Tag breakfast, lunch or dinner, or let it guess." label="Three restaurants placed at breakfast, lunch and dinner" length={6400} still={4400}>
      {(t) => (
        <div className="absolute inset-x-10 top-[38px] grid gap-2">
          {MEALS.map(({ Icon, meal, name, why, at }, i) => (
            <div key={meal} data-show={(t > 400 + i * 900 && t < 6100) || undefined} className={cn("flex items-center gap-3 rounded-xl px-3.5 py-3", PANEL, "shadow-sm", FADE)}>
              <Time className="w-8">{at}</Time>
              <Tile Icon={Icon} />
              <span className="font-semibold">
                {name}
                <Sub>{why}</Sub>
              </span>
              <Badge variant="secondary" className="ml-auto">
                {meal}
              </Badge>
            </div>
          ))}
        </div>
      )}
    </Feature>
  )
}

const NOTE = "Go before 8 am. Cash only at the food stalls."

export function NotesCard() {
  return (
    <Feature title="Notes" text="Opening times, bookings, what to order." label="A note being written for Fushimi Inari" length={6400} still={4800}>
      {(t) => (
        <div className={cn("absolute top-[38px] left-[49px] w-[410px] rounded-xl p-4", PANEL)}>
          <b className="block font-semibold">Fushimi Inari</b>
          <div className="mt-3 h-24 rounded-lg bg-background px-3 py-2.5 text-sm/5 ring-3 ring-ring/40">
            {typed(NOTE, t, 500, 60)}
            <Caret />
          </div>
          <div className="mt-4 flex items-center">
            <span data-show={(t > 3700 && t < 6200) || undefined} className={cn("flex items-center gap-1.5 text-xs text-muted-foreground", FADE)}>
              <StickyNoteIcon className="size-3.5" /> Saved
            </span>
            <span
              className={cn(
                "ml-auto rounded-lg bg-primary px-3 py-1.5 font-medium text-primary-foreground transition-[scale] duration-150 ease-out",
                t > 3450 && t < 3650 && "scale-[0.97]",
              )}
            >
              Save
            </span>
          </div>
        </div>
      )}
    </Feature>
  )
}
