import { CalendarDaysIcon, CopyIcon, DownloadIcon, MapPinIcon, PanelLeftIcon, SearchIcon, SendIcon, SlidersHorizontalIcon, UserPlusIcon } from "lucide-react"
import { count, msg, t as say } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import wide from "./clouds/cloud-1.webp"
import long from "./clouds/cloud-3.webp"
import { typed } from "./loop"
import { Caret, Cursor, Empty, FADE, Group, Item, MapArt, PANEL, PICKED, Pin, Sub } from "./parts"

/** SkyBuddies: one person shares a trip with a code, and a friend joins it. As long as the other demo's scenes. */
export const BUDDY_SCENES = [
  { name: msg("Invite"), caption: msg("Create a code for your trip.") },
  { name: msg("Send"), caption: msg("Send it to a friend.") },
  { name: msg("Join"), caption: msg("They type it under Join Itinerary.") },
  { name: msg("Arrive"), caption: msg("Your trip opens for them too.") },
  { name: msg("Plan"), caption: msg("Plan it together, live.") },
]

const CODE = "K7M2QX"
type Who = { name: string; color: string }
const HOST: Who = { name: "Mia", color: "#8b5cf6" }
const GUEST: Who = { name: "Leo", color: "#f97316" }

/** Positions are in the map area, which is 790 × 600. The last two are added once both are in the trip. */
const PLACES = [
  { name: "Hotel in Kyoto", x: 236, y: 372 },
  { name: "Fushimi Inari", x: 452, y: 478 },
  { name: "Kiyomizu-dera", x: 548, y: 236 },
  { name: "Gion", x: 455, y: 176 },
  { name: "Nishiki Market", x: 292, y: 132 },
]

/** On a phone: how far the window slides, to show the sidebar, a dialog or the map. */
export const buddyLook = (scene: number, s: number) =>
  scene === 1 || ((scene === 0 || scene === 2) && s > 1900) || (scene === 4 && s > 2400) ? 405 : scene === 3 && s < 2600 ? 290 : 0

/** When the friend's code is right, and the trip is theirs too. */
const isIn = (scene: number, s: number) => scene > 3 || (scene === 3 && s > 1500)
/** The friend adds one, and then one of the host's shows by itself. */
const hasGion = (scene: number, s: number) => scene === 4 && s > 1500
const hasMarket = (scene: number, s: number) => scene === 4 && s > 3000

export function Buddies({ scene, s }: { scene: number; s: number }) {
  const guest = scene >= 2
  const menu = scene === 0 || scene === 2
  return (
    <>
      {/* The window is the host's first, and then the friend's. */}
      <div key={guest ? "guest" : "host"} className="flex size-full transition-opacity duration-400 ease-out starting:opacity-0">
        <Sidebar scene={scene} s={s} />
        <Map scene={scene} s={s} />
      </div>
      {menu && <Menu pick={scene === 0 ? "send" : "join"} s={s} />}
      {scene === 3 && <Arrival s={s} />}
      {menu && s < 4700 && <Cursor {...pointer(scene, s)} />}
    </>
  )
}

/** To Advanced, to the row in its menu, and then into the dialog. */
function pointer(scene: number, s: number) {
  if (s < 200) return { x: 330, y: 440 }
  if (s < 900) return { x: 120, y: 572 }
  if (s < 2300) return { x: 120, y: scene === 0 ? 496 : 467 }
  return scene === 0 ? { x: 738, y: 262 } : { x: 790, y: 262 }
}

function Face({ who, active, className }: { who: Who; active?: boolean; className?: string }) {
  return (
    <span className={cn("relative grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white ring-2 ring-sidebar", className)} style={{ background: who.color }}>
      {who.name[0]}
      {active && <i className="absolute -right-0.5 -bottom-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-sidebar" />}
    </span>
  )
}

function Sidebar({ scene, s }: { scene: number; s: number }) {
  const guest = scene >= 2
  const here = !guest || isIn(scene, s)
  const looking = scene === 4 ? typed("Gion", s, 500, 150) : ""
  return (
    <div className="relative flex w-[250px] shrink-0 flex-col gap-[11px] border-r bg-sidebar px-3 py-3.5">
      <span className="flex gap-2 px-0.5 pb-[3px]">
        <i className="size-3 rounded-full bg-[#ff5f57]" />
        <i className="size-3 rounded-full bg-[#febc2e]" />
        <i className="size-3 rounded-full bg-[#28c840]" />
      </span>
      <div className="flex h-6 items-center px-0.5">
        <b className="font-semibold">{here ? say("Kyoto, Japan") : say("New Itinerary")}</b>
        {/* Everyone in it, with a green dot on those who have it open. */}
        {isIn(scene, s) && (
          <span className="ml-auto flex gap-1.5 transition-opacity duration-400 ease-out starting:opacity-0">
            <Face who={HOST} active />
            <Face who={GUEST} active />
          </span>
        )}
      </div>
      <div className="flex h-8 items-center gap-2 rounded-lg bg-background px-2.5 text-muted-foreground ring-1 ring-border">
        <SearchIcon className="size-3.5" />
        {looking && !hasGion(scene, s) ? (
          <span className="text-foreground">
            {looking}
            <Caret />
          </span>
        ) : (
          <span>{say("Search places")}</span>
        )}
      </div>
      <div className="relative grid grid-cols-2 rounded-lg bg-muted p-[3px] font-medium">
        <span className="absolute inset-y-[3px] left-[3px] w-[calc(50%-3px)] rounded-md bg-background shadow-sm dark:bg-input" />
        <span className="relative flex h-[25px] items-center justify-center gap-1.5">
          <MapPinIcon className="size-3.5" /> {say("Places")}
        </span>
        <span className="relative flex h-[25px] items-center justify-center gap-1.5">
          <CalendarDaysIcon className="size-3.5" /> {say("Days")}
        </span>
      </div>
      <div className="-mx-1 flex flex-col gap-[5px]">
        <Group color="#ef4444" name={say("Destinations")}>
          {here ? (
            <>
              <Item name="Fushimi Inari" />
              <Item name="Kiyomizu-dera" />
              {hasGion(scene, s) && <Item name="Gion" />}
            </>
          ) : (
            <Empty />
          )}
        </Group>
        <Group color="#10b981" name={say("Accommodations")}>{here ? <Item name={say("Hotel in Kyoto")} /> : <Empty />}</Group>
        <Group color="#f59e0b" name={say("Restaurants")}>{hasMarket(scene, s) ? <Item name="Nishiki Market" /> : <Empty />}</Group>
      </div>
      <span className={cn("mt-auto flex h-8 items-center gap-2 rounded-lg px-2 font-medium transition-colors", (scene === 0 || scene === 2) && s > 700 && s < 1900 && "bg-sidebar-accent")}>
        <SlidersHorizontalIcon className="size-3.5" /> {say("Advanced")}
      </span>
    </div>
  )
}

/** The trip's menu, as in the planner. Sharing a trip and joining one both start here. */
function Menu({ pick, s }: { pick: "send" | "join"; s: number }) {
  const rows = [
    { id: "join", Icon: UserPlusIcon, color: "text-emerald-500", text: say("Join Itinerary") },
    { id: "send", Icon: SendIcon, color: "text-primary", text: say("Send Itinerary") },
    { id: "export", Icon: DownloadIcon, color: "text-amber-500", text: say("Export Itinerary") },
  ]
  return (
    <div data-show={(s > 700 && s < 1900) || undefined} className={cn("absolute bottom-[52px] left-3 z-20 w-[200px] rounded-xl p-1.5", PANEL, FADE)}>
      {rows.map(({ id, Icon, color, text }) => (
        <span key={id} className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5 transition-colors", id === pick && s > 1300 && PICKED)}>
          <Icon className={cn("size-4", color)} /> {text}
        </span>
      ))}
    </div>
  )
}

function Map({ scene, s }: { scene: number; s: number }) {
  const guest = scene >= 2
  const shows = (i: number) =>
    i === 3 ? hasGion(scene, s) : i === 4 ? hasMarket(scene, s) : !guest || scene > 3 || (scene === 3 && s > 2500 + i * 250)
  return (
    <div className="relative flex-1 overflow-hidden">
      <MapArt />
      {PLACES.map((p, i) => (
        <Pin key={p.name} x={p.x} y={p.y} show={shows(i)} />
      ))}
      <span className="absolute top-3 left-3 grid size-9 place-items-center rounded-lg border bg-background shadow-md">
        <PanelLeftIcon className="size-4" />
      </span>
      {/* Whose window this is. */}
      <span className={cn("absolute top-3 right-3 flex items-center gap-2 rounded-full py-1 pr-3 pl-1 font-medium", PANEL)}>
        <Face who={guest ? GUEST : HOST} className="ring-0" /> {(guest ? GUEST : HOST).name}
      </span>
      {scene === 0 && <SendDialog s={s} />}
      {scene === 1 && <Messages s={s} />}
      {scene === 2 && <JoinDialog s={s} />}
    </div>
  )
}

/** Send Itinerary, where the host makes a code that works for whoever has it. */
function SendDialog({ s }: { s: number }) {
  const made = s > 3200
  return (
    <div data-show={s > 1900 || undefined} className={cn("absolute top-[130px] left-[245px] z-10 grid w-[300px] gap-3.5 rounded-2xl p-4", PANEL, FADE)}>
      <b className="text-base font-semibold">{say("Send Itinerary")}</b>
      <span className="flex h-8 items-center rounded-lg px-2.5 text-muted-foreground ring-1 ring-border">{say("Search by User ID")}</span>
      <div className="flex h-8 items-center gap-3 border-t pt-3.5 box-content">
        <span className="font-medium">{say("Invite Code")}</span>
        <span className={cn("font-mono text-base font-semibold tracking-[0.2em]", !made && "text-muted-foreground")}>{made ? CODE : "______"}</span>
        {made ? (
          <CopyIcon className="size-3.5 text-primary transition-opacity duration-250 starting:opacity-0" />
        ) : (
          <span className={cn("ml-auto flex h-8 items-center rounded-lg border px-2.5 font-medium transition-colors", s > 2900 && "bg-muted")}>{say("Create Code")}</span>
        )}
      </div>
    </div>
  )
}

/** A chat with the friend, who gets the code. */
function Messages({ s }: { s: number }) {
  return (
    <div data-show={s > 400 || undefined} className={cn("absolute top-[130px] left-[245px] z-10 flex w-[300px] flex-col gap-2.5 rounded-2xl p-3.5", PANEL, FADE)}>
      <span className="flex items-center gap-2 border-b pb-2.5 font-semibold">
        <Face who={GUEST} className="ring-0" /> {GUEST.name}
      </span>
      <span data-show={s > 900 || undefined} className={cn("ml-auto rounded-2xl rounded-br-md bg-primary px-3 py-2 text-primary-foreground", FADE)}>
        {say("Join our Kyoto trip!")}
      </span>
      <span data-show={s > 1700 || undefined} className={cn("ml-auto rounded-2xl rounded-br-md bg-primary px-3 py-2 font-mono text-base font-semibold tracking-[0.2em] text-primary-foreground", FADE)}>
        {CODE}
      </span>
      <span data-show={s > 3000 || undefined} className={cn("mr-auto rounded-2xl rounded-bl-md bg-muted px-3 py-2", FADE)}>
        {say("On my way!")}
      </span>
    </div>
  )
}

/** Join An Itinerary: the friend types the code, and the right one goes through by itself. */
function JoinDialog({ s }: { s: number }) {
  const code = typed(CODE, s, 2500, 330)
  return (
    <div data-show={s > 1900 || undefined} className={cn("absolute top-[130px] left-[245px] z-10 grid w-fit gap-4 rounded-2xl p-5", PANEL, FADE)}>
      <b className="text-base font-semibold">{say("Join An Itinerary")}</b>
      <div className="grid gap-2">
        <span className="font-medium">{say("Invite Code")}</span>
        <span className="flex rounded-xl ring-1 ring-border">
          {[...CODE].map((_, i) => (
            <span
              key={i}
              className={cn(
                "grid size-10 place-items-center border-l text-lg font-semibold first:rounded-l-xl first:border-l-0 last:rounded-r-xl",
                i === code.length && s > 2300 && "ring-2 ring-primary",
              )}
            >
              {code[i]}
            </span>
          ))}
        </span>
      </div>
    </div>
  )
}

/** The clouds close over the planner and part again on the trip, as when someone really joins. */
function Arrival({ s }: { s: number }) {
  const closed = s > 100 && s < 1700
  // Dimmed at night, like the clouds on the page.
  const cloud = "absolute w-[640px] max-w-none transition-transform duration-900 ease-in-out motion-reduce:transition-none dark:brightness-50"
  return (
    <div
      data-show={s < 2300 || undefined}
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden bg-linear-to-b from-[#3aa0ff] to-[#c9efff] opacity-0 transition-opacity duration-500 data-show:opacity-100 dark:from-[#0b2a4d] dark:to-[#1d3550]"
    >
      <div data-show={(s > 500 && s < 1900) || undefined} className={cn("absolute inset-x-0 top-[205px] z-10 mx-auto grid w-[260px] justify-items-center gap-2 rounded-2xl p-5 text-center", PANEL, FADE)}>
        <span className="flex -space-x-1.5">
          <Face who={HOST} className="size-9 text-sm ring-popover" />
          <Face who={GUEST} className="size-9 text-sm ring-popover" />
        </span>
        <b className="text-base font-semibold">{say("Kyoto, Japan")}</b>
        <Sub>{count(3, "place")}</Sub>
      </div>
      <img src={long} alt="" className={cn(cloud, "top-[40px] left-0", closed ? "-translate-x-[60px]" : "-translate-x-[700px]")} />
      <img src={wide} alt="" className={cn(cloud, "top-[330px] left-0", closed ? "-translate-x-[120px]" : "-translate-x-[760px]")} />
      <img src={wide} alt="" className={cn(cloud, "top-[20px] right-0", closed ? "translate-x-[110px]" : "translate-x-[760px]")} />
      <img src={long} alt="" className={cn(cloud, "top-[300px] right-0", closed ? "translate-x-[70px]" : "translate-x-[700px]")} />
    </div>
  )
}
