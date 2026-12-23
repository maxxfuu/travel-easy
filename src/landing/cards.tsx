import { BedDoubleIcon, BikeIcon, CheckIcon, ChevronRightIcon, FootprintsIcon, LinkIcon, MapPinIcon, SearchIcon, StarIcon, TrainFrontIcon } from "lucide-react"
import { PlatformLogo } from "@/components/logos"
import { Badge } from "@/components/ui/badge"
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { msg, t as say, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { typed, useLoop } from "./loop"
import { Caret, Cursor, Dot, FADE, Fit, MapArt, PANEL, PICKED, Pin, PlayButton, RouteLine, Spinner, Status, Sub, Time } from "./parts"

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
          <PlayButton className="text-muted-foreground" playing={playing} onClick={toggle} what={title} />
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
  { text: "nishiki market", Icon: SearchIcon, name: "Nishiki Market", detail: msg("Food market · Kyoto, Japan"), x: 104, y: 206 },
  { text: "34.9949, 135.7850", Icon: MapPinIcon, name: "Kiyomizu-dera", detail: msg("From coordinates"), x: 384, y: 192 },
  { text: "maps.google.com/…/Fushimi+Inari", Icon: LinkIcon, name: "Fushimi Inari", detail: msg("From a Google Maps link"), x: 236, y: 236 },
]
/** How long each search takes, and when in it the place is added. */
const SEARCH = 3600
const ADD = 2450

export function FindCard() {
  return (
    <Feature
      title={say("Search or paste")}
      text={say("A name, address, coordinates or Google Maps link.")}
      label={say("Places found by name, coordinates and a map link, each added as a pin on the map")}
      length={SEARCH * QUERIES.length + 1000}
      still={SEARCH * 2 + 2200}
    >
      {(t) => {
        const n = Math.min(Math.floor(t / SEARCH), QUERIES.length - 1)
        const q = QUERIES[n]
        const s = t - n * SEARCH
        const added = s >= ADD
        // Names are typed; the other two arrive in one go, as a paste does.
        const text = added ? "" : n === 0 ? typed(q.text, s, 300, 65) : s > 450 ? q.text : ""
        const done = s > (n === 0 ? 1450 : 800) && !added
        const aim = s > 1600 && s < ADD + 300
        return (
          <>
            <MapArt />
            {QUERIES.map(({ name, x, y }, i) => {
              const on = t > i * SEARCH + ADD && t < SEARCH * QUERIES.length + 700
              return (
                <div key={name}>
                  <Pin x={x} y={y} show={on} />
                  <span
                    data-show={on || undefined}
                    style={{ left: x, top: y + 5 }}
                    className={cn("absolute -translate-x-1/2 rounded-full px-2 py-0.5 text-[11px]/[15px] font-semibold whitespace-nowrap", PANEL, "shadow-sm", FADE)}
                  >
                    {name}
                  </span>
                </div>
              )
            })}
            <div className={cn("absolute top-[18px] left-[49px] flex h-[46px] w-[410px] items-center rounded-xl px-4 text-[15px]", PANEL)}>
              <SearchIcon className="mr-2.5 size-4 text-muted-foreground" />
              {text}
              <Caret />
              {!text && <span className="text-muted-foreground">{say("Search places")}</span>}
            </div>
            <div data-show={done || undefined} className={cn("absolute top-[70px] left-[49px] w-[410px] rounded-xl p-2", PANEL, FADE)}>
              <div className={cn("flex items-center gap-3 rounded-lg p-2.5", PICKED)}>
                <Tile Icon={q.Icon} />
                <span className="font-semibold">
                  {q.name}
                  <Sub>{tr(q.detail)}</Sub>
                </span>
                <Badge className={cn("ml-auto transition-[scale] duration-150 ease-out", s > ADD - 170 && "scale-[0.92]")}>{say("Add")}</Badge>
              </div>
            </div>
            <Cursor x={aim ? 424 : 462} y={aim ? 101 : 232} />
          </>
        )
      }}
    </Feature>
  )
}

const SPOTS = [
  { name: "Sen", platform: "tiktok", said: msg("“I come here every week”") },
  { name: "Menya Kawa", platform: "instagram", said: msg("“Best meal of our trip”") },
  { name: "Toriya", platform: "youtube", said: msg("“Go before noon, it fills up”") },
] as const
/** When the question is sent, Sky starts searching, it writes back, the places pop up, and the first one is added. */
const SENT = 500
const SEARCHING = 1300
const REPLY = 2900
const FOUND = 4500
const ADDED = 6700
/** Pops up from the corner it's anchored to, a little past its size and back, like a message that was just sent. */
const POP =
  "opacity-0 transition-[opacity,translate,scale] duration-150 ease-out data-show:translate-y-0 data-show:scale-100 data-show:opacity-100 data-show:duration-400 data-show:ease-[cubic-bezier(0.34,1.45,0.64,1)] motion-reduce:translate-y-0 motion-reduce:scale-100"

export function SkyCard() {
  return (
    <Feature
      title={say("Ask Sky, the AI")}
      text={say("Say what you're after. Sky finds what locals recommend and pins it.")}
      label={say("Sky answering a question with three places, each from a post on TikTok, Instagram or YouTube")}
      length={9400}
      still={6000}
    >
      {(t) => {
        const on = t > SENT && t < 9100
        const added = t > ADDED
        const aim = t > ADDED - 800 && t < ADDED + 700
        return (
          <>
            <div
              data-show={on || undefined}
              className={cn("absolute top-[20px] right-[49px] flex h-9 origin-bottom-right translate-y-9 scale-60 items-center rounded-2xl rounded-br-md bg-primary px-3.5 text-sm font-medium text-primary-foreground", POP)}
            >
              {say("Where do the locals eat?")}
            </div>
            <div data-show={(t > SEARCHING && t < REPLY) || undefined} className={cn("absolute top-[68px] left-[53px] flex items-center gap-2 text-muted-foreground", FADE)}>
              <Spinner /> {say("Searching what locals post…")}
            </div>
            <div data-show={(on && t > REPLY) || undefined} className={cn("absolute top-[67px] left-[53px] text-sm", FADE)}>
              {typed(say("Three places locals keep going back to:"), t, REPLY + 100, 30)}
            </div>
            <div
              data-show={(on && t > FOUND) || undefined}
              className={cn("absolute top-[98px] left-[49px] w-[410px] origin-top-left translate-y-3 scale-90 rounded-2xl rounded-tl-md p-2", PANEL, POP)}
            >
              {SPOTS.map(({ name, platform, said }, i) => (
                <div key={name} data-show={(on && t > FOUND + 150 + i * 200) || undefined} className={cn("flex h-12 items-center gap-3 rounded-lg px-2.5", FADE, i === 0 && added && PICKED)}>
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted">
                    <PlatformLogo platform={platform} className="size-4" />
                  </span>
                  <span className="font-semibold">
                    {name}
                    <Sub>{say(said)}</Sub>
                  </span>
                  <Badge variant={i === 0 ? "default" : "secondary"} className={cn("ml-auto transition-[scale] duration-150 ease-out", i === 0 && t > ADDED - 170 && !added && "scale-[0.92]")}>
                    {i === 0 && added ? <CheckIcon /> : say("Add")}
                  </Badge>
                </div>
              ))}
            </div>
            <Cursor x={aim ? 428 : 474} y={aim ? 130 : 254} />
          </>
        )
      }}
    </Feature>
  )
}

export function RouteCard() {
  return (
    <Feature title={say("Best route")} text={say("One click finds the order with the least travel.")} label={say("Three stops being connected by a route")} length={5600} still={4000}>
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
                  <b className="font-semibold text-foreground">{say("{time} of travel", { time: say("{n} min", { n: 38 }) })}</b> {say("down from {time}", { time: say("{h} h {n} min", { h: 1, n: 5 }) })}
                </>
              ) : (
                <>
                  <Spinner /> {say("Finding the best route…")}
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
  { Icon: TrainFrontIcon, name: "JR Nara Line", detail: msg("To Inari, then walk 3 min"), min: 12 },
  { Icon: BikeIcon, name: "Bike", detail: msg("Rental or shared"), min: 19 },
  { Icon: FootprintsIcon, name: "Walk", detail: msg("About 3 km"), min: 42 },
]

export function WaysCard() {
  return (
    <Feature title={say("Every way there")} text={say("Trains, subways, buses, bikes and walking, timed.")} label={say("Train, bike and walking times between two places")} length={6000} still={4000}>
      {(t) => (
        <div className={cn("absolute top-[36px] left-[49px] w-[410px] rounded-xl p-2", PANEL)}>
          <b className="block px-2.5 py-2 font-semibold">{say("{a} to {b}", { a: say("Kyoto Station"), b: "Fushimi Inari" })}</b>
          {WAYS.map(({ Icon, name, detail, min }, i) => {
            const on = t > 400 + i * 200 && t < 5700
            const best = i === 0 && t > 1900
            return (
              <div key={name} data-show={on || undefined} className={cn("flex items-center gap-3 rounded-lg px-2.5 py-2", FADE, best && PICKED)}>
                <Tile Icon={Icon} />
                <span className="w-40 font-semibold">
                  {tr(name)}
                  <Sub>{tr(detail)}</Sub>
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
                <Time className="w-10 text-right">{say("{n} min", { n: min })}</Time>
              </div>
            )
          })}
        </div>
      )}
    </Feature>
  )
}

const HOTELS = [
  { name: "Lantern House", rating: "9.2", away: "300 m", price: "$84" },
  { name: "Hotel Kamo View", rating: "8.9", away: "450 m", price: "$71" },
  { name: "Maple Stay", rating: "8.7", away: "600 m", price: "$58" },
]

export function StayCard() {
  return (
    <Feature title={say("Where to stay")} text={say("The best area for your trip, with hotels and live prices.")} label={say("The best area to stay drawn on the map, with three hotels and their prices")} length={6800} still={4800}>
      {(t) => {
        const found = t > 1700 && t < 6400
        return (
          <>
            <MapArt />
            <svg className="absolute inset-0 size-full" viewBox={`0 0 ${W} ${H}`}>
              <path
                d="M92 92 138 74 186 96 204 142 184 196 132 212 84 186 70 134Z"
                data-show={found || undefined}
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray=".1 8"
                className="origin-[137px_143px] scale-95 fill-[#ea4335]/15 stroke-[#ea4335] opacity-0 transition-[opacity,scale] duration-300 ease-out data-show:scale-100 data-show:opacity-100 motion-reduce:scale-100"
              />
            </svg>
            <Pin x={112} y={134} />
            <Pin x={166} y={176} />
            <Pin x={46} y={238} />
            <Status show={t > 300 && t < 1700}>
              <Spinner /> {say("Finding the best area to stay…")}
            </Status>
            <div data-show={found || undefined} className={cn("absolute top-[27px] right-6 w-[248px] rounded-xl p-2", PANEL, FADE)}>
              <span className="block px-2 pt-1 pb-1.5 font-semibold">
                Gion
                <Sub>{say("Closest to everything")}</Sub>
              </span>
              {HOTELS.map(({ name, rating, away, price }, i) => (
                <div
                  key={name}
                  data-show={(found && t > 2100 + i * 250) || undefined}
                  className={cn("flex items-center gap-2.5 rounded-lg px-2 py-2", FADE, i === 0 && t > 3400 && PICKED)}
                >
                  <Tile Icon={BedDoubleIcon} />
                  <span className="font-semibold">
                    {name}
                    <Sub className="flex items-center gap-1">
                      <StarIcon className="size-2.5 fill-amber-400 text-amber-400" /> {rating} · {away}
                    </Sub>
                  </span>
                  <b className="ml-auto font-semibold tabular-nums">{price}</b>
                </div>
              ))}
            </div>
          </>
        )
      }}
    </Feature>
  )
}

/** The planner's own words in each language. */
const LANGUAGES = [
  { id: "en", button: "EN", trip: "My itinerary", tabs: ["Places", "Days", "Stays"], groups: ["Destinations", "Places to Stay", "Places to Eat"] },
  { id: "zh-TW", button: "中文", trip: "我的行程", tabs: ["地點", "日程", "住宿"], groups: ["目的地", "住宿", "餐飲"] },
  { id: "es", button: "ES", trip: "Mi itinerario", tabs: ["Lugares", "Días", "Dormir"], groups: ["Destinos", "Alojamiento", "Dónde comer"] },
]
const COLORS = ["#3b82f6", "#f59e0b", "#10b981"]
const EACH = 2400

export function LanguageCard() {
  return (
    <Feature
      title={say("Your language")}
      text={say("English, 中文 or Español. One click switches it all.")}
      label={say("The planner switching between English, Chinese and Spanish")}
      length={EACH * LANGUAGES.length}
      still={EACH + 800}
    >
      {(t) => {
        const now = Math.floor(t / EACH)
        const s = t % EACH
        const pressed = s > EACH - 200
        return (
          <>
            <div className={cn("absolute top-[38px] left-[49px] h-[204px] w-[318px] rounded-xl", PANEL)}>
              {LANGUAGES.map(({ id, trip, tabs, groups }, i) => (
                <div
                  key={id}
                  lang={id}
                  className={cn("absolute inset-0 p-4 transition-[opacity,filter] duration-250 ease-out motion-reduce:transition-none", i !== now && "opacity-0 blur-[3px]")}
                >
                  <b className="block text-[15px] font-semibold">{trip}</b>
                  <div className="mt-3 grid grid-cols-3 rounded-lg bg-muted p-1 text-center text-xs font-medium text-muted-foreground">
                    {tabs.map((tab, n) => (
                      <span key={tab} className={cn("rounded-md py-1", n === 0 && "bg-background text-foreground shadow-xs")}>
                        {tab}
                      </span>
                    ))}
                  </div>
                  <div className="mt-2.5 grid">
                    {groups.map((group, n) => (
                      <span key={group} className="flex h-8 items-center gap-2 font-medium">
                        <Dot color={COLORS[n]} /> {group}
                        <ChevronRightIcon className="size-3 text-muted-foreground" />
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
            <div className={cn("absolute top-[38px] right-[49px] grid size-14 place-items-center rounded-xl text-[15px] font-semibold transition-[scale] duration-150 ease-out", PANEL, pressed && "scale-[0.94]")}>
              {LANGUAGES.map(({ id, button }, i) => (
                <span
                  key={id}
                  className={cn("col-start-1 row-start-1 transition-[opacity,scale,filter] duration-250 ease-out motion-reduce:transition-none", i !== now && "scale-50 opacity-0 blur-[3px]")}
                >
                  {button}
                </span>
              ))}
            </div>
            <Cursor x={s > 1300 || s < 350 ? 438 : 420} y={s > 1300 || s < 350 ? 72 : 168} />
          </>
        )
      }}
    </Feature>
  )
}
