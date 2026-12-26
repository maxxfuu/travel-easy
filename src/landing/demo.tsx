import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { ArrowUpIcon, BikeIcon, CalendarDaysIcon, CheckIcon, DownloadIcon, FootprintsIcon, MapPinIcon, PanelLeftIcon, RotateCcwIcon, SearchIcon, SlidersHorizontalIcon, SparklesIcon, TrainFrontIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { count, dateLocale, getLang, msg, t as say, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { typed, useLoop } from "./loop"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Buddies, BUDDY_SCENES, buddyLook } from "./buddies"
import { Caret, Cursor, Dot, Empty, FADE, Fit, Group, Item, MapArt, Num, PANEL, PICKED, Pin, PlayButton, RouteLine, Spinner, Status, Sub, Time } from "./parts"

const SCENE = 5000
const SCENES = [
  { name: msg("Ask"), caption: msg("Ask Sky, the AI, where locals go.") },
  { name: msg("Find"), caption: msg("See its finds on your map.") },
  { name: msg("Route"), caption: msg("Get the quickest way round.") },
  { name: msg("Go"), caption: msg("Follow along, stop by stop.") },
  { name: msg("Share"), caption: msg("Send the trip to a friend.") },
]

/** Positions are in the map area, which is 790 × 600. */
const STOPS = [
  { name: "Hotel in Kyoto", kind: msg("Accommodations"), color: "#10b981", x: 236, y: 372, time: "8:30", blurb: msg("Start near the station.") },
  { name: "Fushimi Inari", kind: msg("Destinations"), color: "#ef4444", x: 452, y: 478, time: "8:45", blurb: msg("Go early for quiet gates.") },
  { name: "Kiyomizu-dera", kind: msg("Destinations"), color: "#ef4444", x: 548, y: 236, time: "10:30", blurb: msg("See the wooden stage.") },
  { name: "Nishiki Market", kind: msg("Restaurants"), color: "#f59e0b", x: 292, y: 132, time: "12:15", blurb: msg("Graze through lunch.") },
]
const LEGS = [
  { Icon: TrainFrontIcon, text: "JR Nara Line", min: 8 },
  { Icon: BikeIcon, text: "Bike", min: 22 },
  { Icon: FootprintsIcon, text: "Walk", min: 24 },
]
const ROUTE = "M236 372C300 372 400 430 452 478C500 420 560 330 548 236C480 170 380 130 292 132"

/** On a phone the whole window would be too small to read, so a narrower one slides between the sidebar and the map. */
const PHONE = 520
const phone = matchMedia("(max-width: 639px)")
const usePhone = () =>
  useSyncExternalStore(
    (changed) => {
      phone.addEventListener("change", changed)
      return () => phone.removeEventListener("change", changed)
    },
    () => phone.matches,
  )

/** The two demos: the planner by itself, and SkyBuddies, which is planning a trip together. */
const DEMOS = {
  hop: {
    name: "SkyHop",
    scenes: SCENES,
    /** What's shown, paused, with "Reduce motion" on. */
    still: SCENE * 2 + 4200,
    label: msg("Demo of SkyHop: asking the AI for places in Kyoto, planning the best route for a day, and sending the trip to a friend"),
  },
  buddies: {
    name: "SkyBuddies",
    scenes: BUDDY_SCENES,
    still: SCENE * 4 + 4200,
    label: msg("Demo of SkyBuddies: making an invite code for a trip, sending it to a friend, and the friend joining the trip with it"),
  },
}
type Which = keyof typeof DEMOS

export function Demo() {
  const small = usePhone()
  const [which, setWhich] = useState<Which>("hop")
  const { scenes, still, label } = DEMOS[which]
  const { ref, t, playing, running, seeks, toggle, play, seek } = useLoop(SCENE * scenes.length, still)
  const scene = Math.floor(t / SCENE)
  const s = t % SCENE
  // The chat is on the right. After that, the sidebar first, and then what happens on the map.
  const hopLook = scene < 2 ? 560 : (scene === 2 && s > 1400) || scene === 3 || (scene === 4 && s > 1900) ? 405 : 0
  const look = which === "hop" ? hopLook : buddyLook(scene, s)
  const pick = (next: Which) => {
    setWhich(next)
    // From its start, or with "Reduce motion" on, the one moment that says the most.
    seek(matchMedia("(prefers-reduced-motion: reduce)").matches ? DEMOS[next].still : 0)
  }

  return (
    <Tabs value={which} onValueChange={(next) => pick(next as Which)} className="mx-auto max-w-6xl gap-3 px-3 pb-16 sm:px-6 sm:pb-20" ref={ref}>
      <TabsList aria-label={say("Demo")}>
        {(Object.keys(DEMOS) as Which[]).map((key) => (
          <TabsTrigger key={key} value={key} className="px-3">
            {DEMOS[key].name}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value={which}>
      <div className="overflow-hidden rounded-xl bg-linear-to-br from-[#0070e0] via-[#22b1ff] to-[#b9ecff] shadow-2xl ring-1 shadow-sky-950/15 ring-foreground/10 sm:rounded-2xl dark:from-[#0b3d6e] dark:via-[#1a2a38] dark:to-[#202327] dark:shadow-black">
        <Fit width={small ? PHONE : 1200} height={690} label={say(label)}>
          <div className="absolute inset-x-20 top-10 h-[600px] overflow-hidden rounded-xl bg-background shadow-2xl ring-1 shadow-sky-950/25 ring-foreground/10 max-sm:inset-x-5 dark:shadow-black">
            <div
              style={{ transform: small && look ? `translateX(-${look}px)` : undefined }}
              className="relative flex h-full w-[1040px] transition-transform duration-600 ease-in-out motion-reduce:transition-none"
            >
              {which === "buddies" ? (
                <Buddies scene={scene} s={s} />
              ) : (
                <>
                  <Sidebar scene={scene} s={s} />
                  <Map scene={scene} s={s} />
                  {scene < 2 && <Chat scene={scene} s={s} />}
                  {scene === 4 && <Export s={s} />}
                </>
              )}
            </div>
          </div>
          <Caption key={`${which}${scene}`} text={say(scenes[scene].caption)} s={s} />
        </Fit>
      </div>
      <div className="mt-5 flex items-start gap-2">
        <PlayButton className="size-8" playing={playing} onClick={toggle} what={say("demo")} />
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label={say("Restart Demo")}
          onClick={() => {
            seek(0)
            play()
          }}
        >
          <RotateCcwIcon className="size-3.5" />
        </Button>
        <div className="ml-2 grid flex-1 grid-cols-5 gap-2.5">
          {scenes.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              aria-current={i === scene || undefined}
              onClick={() => seek(i * SCENE)}
              className="rounded-sm pt-3 pb-1 text-left text-xs text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-current:text-foreground"
            >
              <span className="block h-1 overflow-hidden rounded-full bg-primary/15">
                <Progress key={`${which}${seeks}`} done={i < scene ? 1 : i > scene ? 0 : s / SCENE} running={running && i === scene} />
              </span>
              <span className="mt-1.5 block">{say(name)}</span>
            </button>
          ))}
        </div>
      </div>
      </TabsContent>
    </Tabs>
  )
}

/** Fills over a scene. The browser runs the whole stretch itself, so it glides however busy the page is. */
function Progress({ done, running }: { done: number; running: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)
  const from = useRef(done)
  useEffect(() => {
    from.current = done
  })
  useEffect(() => {
    if (!running) return
    const fill = ref.current!.animate(
      { transform: [`scaleX(${from.current})`, "scaleX(1)"] },
      { duration: (1 - from.current) * SCENE, fill: "forwards" },
    )
    return () => fill.cancel()
  }, [running])
  return <span ref={ref} className="block h-full origin-left rounded-full bg-primary" style={{ transform: `scaleX(${done})` }} />
}

function Caption({ text, s }: { text: string; s: number }) {
  return (
    <div
      data-show={(s > 300 && s < SCENE - 250) || undefined}
      className={cn("absolute inset-x-0 bottom-5 mx-auto w-fit rounded-xl bg-neutral-950/85 px-5 py-2.5 text-lg/6 font-semibold tracking-tight whitespace-pre text-white", FADE)}
    >
      {/* Lit word by word, or in Chinese, which has no spaces, character by character. */}
      {(getLang() === "zh" ? [...text] : text.split(/(?<= )/)).map((w, i) => (
        <span key={i} data-lit={s > 500 + i * (getLang() === "zh" ? 80 : 140) || undefined} className="opacity-45 transition-opacity duration-250 data-lit:opacity-100">
          {w}
        </span>
      ))}
    </div>
  )
}

/** What Sky finds, in the order it's added. */
const FOUND = [1, 2, 3]
const isFound = (i: number, scene: number, s: number) => scene > 1 || (scene === 1 && s > 500 + i * 300)
const isAdded = (i: number, scene: number, s: number) => scene > 1 || (scene === 1 && s > 1900 + i * 550)

function Sidebar({ scene, s }: { scene: number; s: number }) {
  const days = scene >= 2
  const added = (i: number) => isAdded(i, scene, s)
  return (
    <div className="relative flex w-[250px] shrink-0 flex-col gap-[11px] border-r bg-sidebar px-3 py-3.5">
      <span className="flex gap-2 px-0.5 pb-[3px]">
        <i className="size-3 rounded-full bg-[#ff5f57]" />
        <i className="size-3 rounded-full bg-[#febc2e]" />
        <i className="size-3 rounded-full bg-[#28c840]" />
      </span>
      <div className="flex h-8 items-center gap-2 rounded-lg bg-background px-2.5 text-muted-foreground ring-1 ring-border">
        <SearchIcon className="size-3.5" />
        <span>{say("Search places")}</span>
      </div>
      <div className="relative grid grid-cols-2 rounded-lg bg-muted p-[3px] font-medium">
        <span
          data-days={days || undefined}
          className="absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-md bg-background shadow-sm transition-[translate] duration-250 ease-drawer data-days:translate-x-full motion-reduce:transition-none dark:bg-input"
        />
        <span className="relative flex h-[25px] items-center justify-center gap-1.5">
          <MapPinIcon className="size-3.5" /> {say("Places")}
        </span>
        <span className="relative flex h-[25px] items-center justify-center gap-1.5">
          <CalendarDaysIcon className="size-3.5" /> {say("Days")}
        </span>
      </div>
      {days ? (
        <div className="-mx-1">
          <b className="block px-1.5 pt-0.5 pb-1 font-semibold">
            {say("Day {n}", { n: 1 })}
            <Sub>
              {new Date(2027, 0, 10).toLocaleDateString(dateLocale(), { weekday: "short", month: "short", day: "numeric" })} · {count(STOPS.length, "stop")}
            </Sub>
          </b>
          {STOPS.map((p, i) => {
            const leg = LEGS[i - 1]
            const routed = scene > 2 || s > 2200 + i * 350
            return (
              <div key={p.name} className={FADE} data-show={scene > 2 || s > 200 + i * 200 || undefined}>
                {leg && (
                  <div
                    data-show={routed || undefined}
                    className="ml-[15px] flex items-center gap-1.5 border-l-2 border-dotted py-[3px] pr-1.5 pl-3.5 text-[11px] text-muted-foreground opacity-0 transition-opacity duration-250 data-show:opacity-100"
                  >
                    <leg.Icon className="size-3" /> {tr(leg.text)} <span className="ml-auto tabular-nums">{say("{n} min", { n: leg.min })}</span>
                  </div>
                )}
                <div className={cn("flex items-center gap-2 rounded-lg p-1.5 transition-colors", scene === 3 && currentStop(s) === i && PICKED)}>
                  <Num n={i + 1} />
                  <span className="font-semibold">
                    {tr(p.name)}
                    <Sub>{say(p.kind)}</Sub>
                  </span>
                  <Time data-show={routed || undefined} className="ml-auto opacity-0 transition-opacity duration-200 data-show:opacity-100">
                    {p.time}
                  </Time>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="-mx-1 flex flex-col gap-[5px]">
          <Group color="#ef4444" name={say("Destinations")}>
            {added(1) ? <Item name="Fushimi Inari" /> : <Empty />}
            {added(2) && <Item name="Kiyomizu-dera" />}
          </Group>
          <Group color="#10b981" name={say("Accommodations")}>
            <Item name={say("Hotel in Kyoto")} />
          </Group>
          <Group color="#f59e0b" name={say("Restaurants")}>
            {added(3) ? <Item name="Nishiki Market" /> : <Empty />}
          </Group>
        </div>
      )}
      <span className={cn("mt-auto flex h-8 items-center gap-2 rounded-lg px-2 font-medium transition-colors", scene === 4 && s > 700 && s < 1900 && "bg-sidebar-accent")}>
        <SlidersHorizontalIcon className="size-3.5" /> {say("Advanced")}
      </span>
    </div>
  )
}

/** Sky's chat, over the map like in the planner. They ask, and what it found can be added. */
function Chat({ scene, s }: { scene: number; s: number }) {
  const question = say("Where do the locals go in Kyoto?")
  // As long in Chinese, where a sentence has fewer characters.
  const typing = typed(question, s, 600, 1700 / question.length)
  const sent = scene === 1 || s > 2700
  return (
    <div className={cn("absolute right-4 bottom-7 z-10 flex w-[300px] flex-col rounded-2xl", PANEL)}>
      {sent && (
        <div className="flex h-[212px] flex-col gap-2.5 px-3.5 pt-3.5 transition-opacity duration-250 ease-out starting:opacity-0">
          <span className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-muted px-3 py-2">{question}</span>
          {scene === 0 ? (
            <span className="flex items-center gap-2 text-muted-foreground">
              <Spinner /> {say("Searching what locals post…")}
            </span>
          ) : (
            <>
              <span>{say("People who live there keep going back to these.")}</span>
              <span className="flex flex-wrap gap-1.5">
                {FOUND.map((i) => (
                  <span key={i} data-show={isFound(i, scene, s) || undefined} className={cn("flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs", isAdded(i, scene, s) && "text-muted-foreground", FADE)}>
                    {isAdded(i, scene, s) && <CheckIcon className="size-3" />}
                    {STOPS[i].name}
                  </span>
                ))}
              </span>
            </>
          )}
        </div>
      )}
      <div className={cn("flex items-center gap-2 p-3.5", sent && "border-t")}>
        <SparklesIcon className="size-4 shrink-0 text-primary" />
        <span className={cn("flex-1", (sent || !typing) && "text-muted-foreground")}>
          {sent || !typing ? say("Ask Sky") : typing}
          {!sent && <Caret />}
        </span>
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground transition-opacity", (sent || !typing) && "opacity-50")}>
          <ArrowUpIcon className="size-4" />
        </span>
      </div>
    </div>
  )
}

/** The trip goes out as a file, from the menu it has in the planner. */
function Export({ s }: { s: number }) {
  return (
    <>
      <div data-show={(s > 700 && s < 1900) || undefined} className={cn("absolute bottom-[52px] left-3 z-20 w-[200px] rounded-xl p-1.5", PANEL, FADE)}>
        <span className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors", s > 1300 && PICKED)}>
          <DownloadIcon className="size-4 text-primary" /> {say("Export Itinerary")}
        </span>
      </div>
      {s < 2200 && <Cursor x={s < 200 ? 330 : 120} y={s < 200 ? 440 : s < 900 ? 572 : 528} />}
    </>
  )
}

/** A chat with a friend, who gets the trip. */
function Friend({ s }: { s: number }) {
  return (
    <div data-show={s > 1900 || undefined} className={cn("absolute top-[130px] left-[245px] z-10 flex w-[300px] flex-col gap-2.5 rounded-2xl p-3.5", PANEL, FADE)}>
      <span data-show={s > 2200 || undefined} className={cn("ml-auto w-[210px] rounded-2xl rounded-br-md bg-primary p-3 text-primary-foreground", FADE)}>
        <span className="flex items-center gap-2 font-semibold">
          <MapPinIcon className="size-4" /> {say("Kyoto, Japan")}
        </span>
        <span className="mt-1 block text-[11px]/[15px] opacity-85">
          {count(1, "day")} · {count(STOPS.length, "stop")}
        </span>
      </span>
      <span data-show={s > 2700 || undefined} className={cn("ml-auto rounded-2xl rounded-br-md bg-primary px-3 py-2 text-primary-foreground", FADE)}>
        {say("Here's our trip!")}
      </span>
      <span data-show={s > 3500 || undefined} className={cn("mr-auto rounded-2xl rounded-bl-md bg-muted px-3 py-2", FADE)}>
        {say("Looks great. When do we go?")}
      </span>
    </div>
  )
}

/** Which stop is current while a scene steps through the day. */
const currentStop = (s: number) => (s < 900 ? 0 : s < 1900 ? 1 : s < 2900 ? 2 : 3)

function Map({ scene, s }: { scene: number; s: number }) {
  const current = scene === 3 ? currentStop(s) : -1
  return (
    <div className="relative flex-1 overflow-hidden">
      <MapArt />
      <RouteLine id="demo-route" d={ROUTE} width={790} height={600} show={scene > 2 || (scene === 2 && s > 2000)} />
      {STOPS.map((p, i) => (
        <Pin
          key={p.name}
          x={p.x}
          y={p.y}
          label={scene >= 2 ? i + 1 : undefined}
          show={i === 0 || isFound(i, scene, s)}
          current={i === current}
        />
      ))}
      <span className="absolute top-3 left-3 grid size-9 place-items-center rounded-lg border bg-background shadow-md">
        <PanelLeftIcon className="size-4" />
      </span>
      <Status show={scene === 2 && s > 400 && s < 4500}>
        {s < 2000 ? (
          <>
            <Spinner /> {say("Comparing trains, bikes and walking…")}
          </>
        ) : (
          <>
            <b className="font-semibold text-foreground">{say("{time} of travel", { time: say("{n} min", { n: 54 }) })}</b> {say("down from {time}", { time: say("{h} h {n} min", { h: 1, n: 31 }) })}
          </>
        )}
      </Status>
      {scene === 4 && <Friend s={s} />}
      <div data-show={(scene === 3 && s > 150) || undefined} className={cn("absolute inset-x-0 bottom-16", FADE)}>
        <div
          className="flex gap-3 transition-transform duration-400 ease-in-out motion-reduce:transition-none"
          style={{ transform: `translateX(${280 - Math.max(0, current) * 242}px)` }}
        >
          {STOPS.map((p, i) => (
            <div key={p.name} className={cn("w-[230px] shrink-0 rounded-xl p-3 transition-shadow duration-200", PANEL, i === current && "ring-2 ring-primary")}>
              <span className="flex items-center gap-2 font-semibold">
                <Num n={i + 1} /> {tr(p.name)} <Time className="ml-auto font-normal">{p.time}</Time>
              </span>
              <Sub className="mt-1.5 flex items-center gap-1.5">
                <Dot color={p.color} /> {say(p.kind)}
              </Sub>
              <p className="mt-1 text-xs">{say(p.blurb)}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
