import { useEffect, useRef, useState } from "react"
import { PauseIcon, PlayIcon } from "lucide-react"
import { motion, stagger, useReducedMotion, type Variants } from "motion/react"
import { Button } from "@/components/ui/button"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** Fades and lifts something in while it has `data-show`; quicker on the way out. */
export const FADE =
  "translate-y-1.5 opacity-0 transition-[opacity,translate] duration-150 ease-out data-show:translate-y-0 data-show:opacity-100 data-show:duration-250 motion-reduce:translate-y-0"
/** A raised panel inside a drawing. */
export const PANEL = "bg-popover shadow-xl shadow-black/10 ring-1 ring-foreground/10 dark:shadow-black/50"
/** The picked row or card inside a drawing. */
export const PICKED = "bg-primary/10 dark:bg-primary/20"
const ROAD = "fill-none stroke-white stroke-[6] dark:stroke-zinc-700"

/** Draws children at a fixed design size and scales them to the width available. */
export function Fit({ width, height, label, children }: { width: number; height: number; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setScale(e.contentRect.width / width))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [width])
  return (
    <div ref={ref} className="relative w-full overflow-hidden" role="img" aria-label={label} style={{ aspectRatio: `${width} / ${height}` }}>
      <div
        className="absolute top-0 left-0 origin-top-left text-[13px]/[17px] text-foreground select-none"
        aria-hidden
        inert
        style={{ width, height, transform: `scale(${scale})` }}
      >
        {children}
      </div>
    </div>
  )
}

/** Eases content up into place the first time it scrolls into view. With reduced motion it only fades. */
export function Reveal({ delay = 0, className, children }: { delay?: number; className?: string; children: React.ReactNode }) {
  const still = useReducedMotion()
  return (
    <motion.div
      className={className}
      // A whole `transform`, rather than `y`, so the browser can run it off the main thread.
      initial={{ opacity: 0, transform: still ? "none" : "translateY(32px) scale(0.98)" }}
      whileInView={{ opacity: 1, transform: still ? "none" : "translateY(0px) scale(1)" }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.7, delay, ease: [0.23, 1, 0.32, 1] }}
    >
      {children}
    </motion.div>
  )
}

/** Starts its steps one after the other, top down, the first time it scrolls into view. */
export function Cascade({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="shown"
      viewport={{ once: true, amount: 0.15 }}
      variants={{ hidden: {}, shown: { transition: { delayChildren: stagger(0.1) } } }}
    >
      {children}
    </motion.div>
  )
}

/** How one step of a `Cascade` eases in. With reduced motion it only fades. */
export function useStep(): Variants {
  const still = useReducedMotion()
  return {
    hidden: { opacity: 0, transform: still ? "none" : "translateY(24px)" },
    shown: { opacity: 1, transform: still ? "none" : "translateY(0px)", transition: { duration: 0.7, ease: [0.23, 1, 0.32, 1] } },
  }
}

export function PlayButton({ playing, onClick, what, className }: { playing: boolean; onClick: () => void; what: string; className?: string }) {
  const Icon = playing ? PauseIcon : PlayIcon
  return (
    <Button variant="ghost" size="icon-xs" className={cn("rounded-full", className)} onClick={onClick} aria-label={t(playing ? "Pause “{name}”" : "Play “{name}”", { name: what })}>
      <Icon fill="currentColor" strokeWidth={0} />
    </Button>
  )
}

export const Sub = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <small className={cn("block text-[11px]/[15px] font-normal text-muted-foreground", className)}>{children}</small>
)

export const Time = ({ className, ...props }: React.ComponentProps<"time">) => (
  <time className={cn("text-[11px] text-muted-foreground tabular-nums", className)} {...props} />
)

export const Dot = ({ color }: { color: string }) => <i className="inline-block size-[7px] shrink-0 rounded-full" style={{ background: color }} />

/** A stop's number in a day. */
export const Num = ({ n }: { n: number }) => (
  <i className="grid size-5 shrink-0 place-items-center rounded-full bg-[#ea4335] text-[10px] font-bold text-white not-italic">{n}</i>
)

export const Empty = () => <Sub className="px-1 py-[5px]">{t("Nothing saved yet")}</Sub>

/** A category in the sidebar, with what's saved in it. */
export const Group = ({ color, name, children }: { color: string; name: string; children: React.ReactNode }) => (
  <div className="rounded-lg px-1.5 py-[5px]">
    <span className="flex h-6 items-center gap-2 text-xs font-medium text-muted-foreground">
      <Dot color={color} /> {name}
    </span>
    {children}
  </div>
)

export const Item = ({ name }: { name: string }) => (
  <span className="block px-1 py-[5px] font-semibold transition-opacity duration-250 ease-out starting:opacity-0">
    {name}
    <Sub>{t("Kyoto, Japan")}</Sub>
  </span>
)

export const Caret = () => <span className="inline-block h-[17px] w-[1.5px] shrink-0 bg-primary align-[-3px]" />

export const Spinner = () => <span className="size-3 animate-spin rounded-full border-2 border-border border-t-primary" />

/** The pill over the map that says what the planner is doing. */
export function Status({ show, className, children }: { show: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div
      data-show={show || undefined}
      className={cn(
        "absolute inset-x-0 top-3.5 z-10 mx-auto flex w-fit items-center gap-1.5 rounded-full px-4 py-2 whitespace-nowrap text-muted-foreground",
        PANEL,
        FADE,
        className,
      )}
    >
      {children}
    </div>
  )
}

export function Pin({ x, y, label, show = true, current }: { x: number; y: number; label?: number; show?: boolean; current?: boolean }) {
  return (
    <div
      data-show={show || undefined}
      data-current={current || undefined}
      style={{ left: x, top: y }}
      className="absolute -mt-8 -ml-[17px] size-[34px] origin-[50%_94%] -translate-y-2.5 scale-95 opacity-0 drop-shadow-md transition-[opacity,translate,scale] duration-250 ease-out data-show:translate-y-0 data-show:scale-100 data-show:opacity-100 data-show:data-current:scale-128 motion-reduce:transition-opacity"
    >
      <svg width="34" height="34" viewBox="0 0 24 24">
        <path
          d="M12 1.6C7.7 1.6 4.3 5 4.3 9.3c0 5.5 6.6 11.900 7.1 12.400.3.3.9.3 1.200 0 .5-.5 7.100-6.900 7.100-12.400 0-4.300-3.400-7.700-7.700-7.700z"
          fill="#ea4335"
          stroke="#b31412"
          strokeWidth="0.9"
        />
        {label ? (
          <text x="12" y="12.4" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">
            {label}
          </text>
        ) : (
          <circle cx="12" cy="9.6" r="3" fill="#b31412" />
        )}
      </svg>
    </div>
  )
}

/** A simplified drawing of central Kyoto: the Kamo river, the main streets and the eastern hills. */
export function MapArt() {
  return (
    <svg className="absolute inset-0 size-full" viewBox="0 0 800 560" preserveAspectRatio="xMidYMid slice">
      <rect width="800" height="560" className="fill-stone-200/70 dark:fill-zinc-800" />
      <g className="fill-[#d3e9cb] dark:fill-[#20352b]">
        <path d="M640 0C610 70 590 130 600 200s-30 110-10 170-60 90-40 190H800V0z" />
        <path d="M250 70h70v40h-70zM120 250h46v60h-46zM330 340h34v30h-34z" />
      </g>
      <g className="fill-none stroke-[#9fd4f7] stroke-[15] dark:stroke-[#24506f]">
        <path d="M430 0c-14 90 6 150-6 230S380 400 340 560" />
        <path d="M0 420c60 20 110 70 130 140" />
      </g>
      <g className={cn(ROAD, "stroke-3 opacity-70")}>
        <path d="M0 40h600M0 100h590M0 160h580M0 280h590M0 340h570M0 460h540M0 510h530" />
        <path d="M40 0v560M100 0v560M220 0v560M310 0v560M370 0v330M480 0v560M540 0v560" />
      </g>
      <g className={ROAD}>
        <path d="M0 220h560c50 0 90 60 240 70M0 400h560M160 0v560M270 0v560" />
        <path d="M480 560c0-90 40-170 40-260S500 100 510 0" />
      </g>
      <path className="fill-none stroke-zinc-400 stroke-3 dark:stroke-zinc-500" strokeDasharray="9 5" d="M0 372h250c90 0 120 30 170 90s60 80 70 98" />
    </svg>
  )
}

/** A dotted line that draws itself along `d` while shown. Its size must match the map's, so it meets the pins. */
export function RouteLine({ id, d, width, height, show }: { id: string; d: string; width: number; height: number; show: boolean }) {
  return (
    <svg className="absolute inset-0 size-full" viewBox={`0 0 ${width} ${height}`}>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={width} height={height}>
        <path
          d={d}
          pathLength={1}
          data-show={show || undefined}
          strokeDasharray={1}
          className="fill-none stroke-white stroke-[14] transition-[stroke-dashoffset] duration-150 ease-in-out [stroke-dashoffset:1] data-show:duration-1600 data-show:[stroke-dashoffset:0] motion-reduce:transition-none"
        />
      </mask>
      <path d={d} mask={`url(#${id})`} strokeDasharray=".1 10" strokeLinecap="round" className="fill-none stroke-primary stroke-5" />
    </svg>
  )
}

export function Cursor({ x, y, down }: { x: number; y: number; down?: boolean }) {
  return (
    <svg
      width="20"
      height="24"
      viewBox="0 0 20 24"
      data-down={down || undefined}
      style={{ transform: `translate(${x}px, ${y}px)` }}
      className="absolute top-0 left-0 z-30 drop-shadow transition-transform duration-500 ease-in-out data-down:duration-1000 motion-reduce:transition-none"
    >
      <path d="M3 2v16l4.2-3.8 2.8 6.6 3-1.3-2.800-6.400H16z" fill="#111" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  )
}
