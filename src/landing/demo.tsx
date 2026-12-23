import { useEffect, useRef, useSyncExternalStore } from "react"
import { BikeIcon, CalendarDaysIcon, FootprintsIcon, LandmarkIcon, MapPinIcon, PanelLeftIcon, RotateCcwIcon, SearchIcon, TrainFrontIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { count, dateLocale, getLang, msg, t as say, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import { typed, useLoop } from "./loop"
import { Cursor, Dot, Dragged, FADE, Fit, MapArt, PANEL, PICKED, Pin, PlayButton, RouteLine, Spinner, Status, Sub, Time } from "./parts"

const SCENE = 5000
const SCENES = [
  { name: msg("Find"), caption: msg("Search it, and it's on the map.") },
  { name: msg("Sort"), caption: msg("Drag places where they belong.") },
  { name: msg("Plan"), caption: msg("Give each day its stops.") },
  { name: msg("Route"), caption: msg("Get the quickest way round.") },
  { name: msg("Go"), caption: msg("Follow along, stop by stop.") },
]

/** Positions are in the map area, which is 790 × 600. */
const STOPS = [
  { name: "Hotel in Kyoto", kind: msg("Places to Stay"), color: "#10b981", x: 236, y: 372, time: "8:30", blurb: msg("Start near the station.") },
  { name: "Fushimi Inari", kind: msg("Destinations"), color: "#ef4444", x: 452, y: 478, time: "8:45", blurb: msg("Go early for quiet gates.") },
  { name: "Kiyomizu-dera", kind: msg("Destinations"), color: "#ef4444", x: 548, y: 236, time: "10:30", blurb: msg("See the wooden stage.") },
  { name: "Nishiki Market", kind: msg("Places to Eat"), color: "#f59e0b", x: 292, y: 132, time: "12:15", blurb: msg("Graze through lunch.") },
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

export function Demo() {
  const small = usePhone()
  const { ref, t, playing, running, seeks, toggle, play, seek } = useLoop(SCENE * SCENES.length, SCENE * 3 + 4200)
  const scene = Math.floor(t / SCENE)
  const s = t % SCENE
  // Sidebar scenes look left; once something happens on the map, look there.
  const onMap = scene > 2 || (scene === 0 && s > 2900)

  return (
    <div className="mx-auto max-w-6xl px-3 pb-16 sm:px-6 sm:pb-20" ref={ref}>
      <div className="overflow-hidden rounded-xl bg-linear-to-br from-[#0070e0] via-[#22b1ff] to-[#b9ecff] shadow-2xl ring-1 shadow-sky-950/15 ring-foreground/10 sm:rounded-2xl dark:from-[#0b3d6e] dark:via-[#1a2a38] dark:to-[#202327] dark:shadow-black">
        <Fit width={small ? PHONE : 1200} height={690} label={say("Demo of SkyHop: finding places in Kyoto, sorting them, and planning the best route for a day")}>
          <div className="absolute inset-x-20 top-10 h-[600px] overflow-hidden rounded-xl bg-background shadow-2xl ring-1 shadow-sky-950/25 ring-foreground/10 max-sm:inset-x-5 dark:shadow-black">
            <div
              style={{ transform: small && onMap ? "translateX(-405px)" : undefined }}
              className="relative flex h-full w-[1040px] transition-transform duration-600 ease-in-out motion-reduce:transition-none"
            >
              <Sidebar scene={scene} s={s} />
              <Map scene={scene} s={s} />
              {scene === 1 && <Drag s={s} />}
            </div>
          </div>
          <Caption key={scene} text={say(SCENES[scene].caption)} s={s} />
        </Fit>
      </div>
      <div className="mt-5 flex items-start gap-2">
        <PlayButton className="size-8" playing={playing} onClick={toggle} what={say("demo")} />
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label={say("Restart demo")}
          onClick={() => {
            seek(0)
            play()
          }}
        >
          <RotateCcwIcon className="size-3.5" />
        </Button>
        <div className="ml-2 grid flex-1 grid-cols-5 gap-2.5">
          {SCENES.map(({ name }, i) => (
            <button
              key={name}
              type="button"
              aria-current={i === scene || undefined}
              onClick={() => seek(i * SCENE)}
              className="rounded-sm pt-3 pb-1 text-left text-xs text-muted-foreground outline-none transition-colors duration-150 hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-current:text-foreground"
            >
              <span className="block h-1 overflow-hidden rounded-full bg-primary/15">
                <Progress key={seeks} done={i < scene ? 1 : i > scene ? 0 : s / SCENE} running={running && i === scene} />
              </span>
              <span className="mt-1.5 block">{say(name)}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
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

function Sidebar({ scene, s }: { scene: number; s: number }) {
  const days = scene >= 2
  const searching = scene === 0 && s < 3400
  const query = searching ? typed("fushimi inari", s, 700) : ""
  const added = scene > 0 || s > 3400
  const moved = scene > 1 || (scene === 1 && s > 3100)
  return (
    <div className="relative flex w-[250px] shrink-0 flex-col gap-[11px] border-r bg-sidebar px-3 py-3.5">
      <span className="flex gap-2 px-0.5 pb-[3px]">
        <i className="size-3 rounded-full bg-[#ff5f57]" />
        <i className="size-3 rounded-full bg-[#febc2e]" />
        <i className="size-3 rounded-full bg-[#28c840]" />
      </span>
      <div
        data-on={(searching && s > 400) || undefined}
        className="flex h-8 items-center gap-2 rounded-lg bg-background px-2.5 text-muted-foreground ring-1 ring-border transition-shadow duration-150 data-on:ring-3 data-on:ring-ring/50"
      >
        <SearchIcon className="size-3.5" />
        <span className={cn(query && "text-foreground")}>{query || say("Search places")}</span>
      </div>
      <div data-show={(searching && s > 1900) || undefined} className={cn("absolute inset-x-3 top-[82px] z-10 rounded-xl p-1.5", PANEL, FADE)}>
        <span className={cn("flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors", s > 2700 && PICKED)}>
          <LandmarkIcon className="size-4 text-primary" />
          <span className="font-semibold">
            Fushimi Inari
            <Sub>{say("Shrine in Kyoto, Japan")}</Sub>
          </span>
        </span>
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
            const routed = scene > 3 || (scene === 3 && s > 2200 + i * 350)
            return (
              <div key={p.name} className={FADE} data-show={scene > 2 || s > 500 + i * 450 || undefined}>
                {leg && (
                  <div
                    data-show={routed || undefined}
                    className="ml-[15px] flex items-center gap-1.5 border-l-2 border-dotted py-[3px] pr-1.5 pl-3.5 text-[11px] text-muted-foreground opacity-0 transition-opacity duration-250 data-show:opacity-100"
                  >
                    <leg.Icon className="size-3" /> {tr(leg.text)} <span className="ml-auto tabular-nums">{say("{n} min", { n: leg.min })}</span>
                  </div>
                )}
                <div className={cn("flex items-center gap-2 rounded-lg p-1.5 transition-colors", scene === 4 && currentStop(s) === i && PICKED)}>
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
            <Item name="Kiyomizu-dera" />
            {added && <Item name="Fushimi Inari" />}
            {!moved && <Item name="Nishiki Market" ghost={scene === 1 && s > 1300} />}
          </Group>
          <Group color="#10b981" name={say("Places to Stay")}>
            <Item name={say("Hotel in Kyoto")} />
          </Group>
          <Group color="#f59e0b" name={say("Places to Eat")} waiting={scene === 1 && s > 1300 && s < 3100} target={scene === 1 && s > 2200 && s < 3100}>
            {moved ? <Item name="Nishiki Market" /> : <Sub className="h-[42px] px-1 py-[5px]">{say("Nothing saved yet")}</Sub>}
          </Group>
        </div>
      )}
    </div>
  )
}

const Num = ({ n }: { n: number }) => (
  <i className="grid size-5 shrink-0 place-items-center rounded-full bg-[#ea4335] text-[10px] font-bold text-white not-italic">{n}</i>
)

function Group({ color, name, target, waiting, children }: { color: string; name: string; target?: boolean; waiting?: boolean; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        "rounded-lg px-1.5 py-[5px] outline-2 -outline-offset-2 outline-transparent outline-dotted transition-colors",
        waiting && "outline-foreground/20",
        target && "bg-sidebar-accent outline-foreground/80",
      )}
    >
      <span className="flex h-6 items-center gap-2 text-xs font-medium text-muted-foreground">
        <Dot color={color} /> {name}
      </span>
      {children}
    </div>
  )
}

const Item = ({ name, ghost }: { name: string; ghost?: boolean }) => (
  <span className={cn("block px-1 py-[5px] font-semibold transition-opacity duration-150", ghost && "opacity-40")}>
    {name}
    <Sub>{say("Kyoto, Japan")}</Sub>
  </span>
)

function Drag({ s }: { s: number }) {
  const over = s > 1500
  const held = s > 1300 && s < 3100
  return (
    <>
      <Dragged x={24} y={over ? 414 : 249} show={held} className="w-[200px] px-3 py-1.5 font-semibold">
        Nishiki Market
        <Sub>{say("Kyoto, Japan")}</Sub>
      </Dragged>
      <Cursor x={s < 600 ? 340 : 150} y={s < 600 ? 330 : over ? 436 : 271} down={held} />
    </>
  )
}

/** Which stop is current while the last scene steps through the day. */
const currentStop = (s: number) => (s < 900 ? 0 : s < 1900 ? 1 : s < 2900 ? 2 : 3)

function Map({ scene, s }: { scene: number; s: number }) {
  const current = scene === 4 ? currentStop(s) : -1
  return (
    <div className="relative flex-1 overflow-hidden">
      <MapArt />
      <RouteLine id="demo-route" d={ROUTE} width={790} height={600} show={scene === 4 || (scene === 3 && s > 2000)} />
      {STOPS.map((p, i) => (
        <Pin
          key={p.name}
          x={p.x}
          y={p.y}
          label={scene >= 2 ? i + 1 : undefined}
          show={scene === 2 ? s > 500 + i * 450 : i !== 1 || scene > 0 || s > 3000}
          current={i === current || (i === 1 && scene === 0 && s > 3000)}
        />
      ))}
      <span className="absolute top-3 left-3 grid size-9 place-items-center rounded-lg border bg-background shadow-md">
        <PanelLeftIcon className="size-4" />
      </span>
      <Status show={scene === 3 && s > 400 && s < 4500}>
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
      <div data-show={(scene === 4 && s > 150) || undefined} className={cn("absolute inset-x-0 bottom-16", FADE)}>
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
