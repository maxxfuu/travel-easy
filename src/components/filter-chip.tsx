import { Children } from "react"
import { cn } from "@/lib/utils"

export function FilterChip({
  active,
  onClick,
  count,
  color,
  children,
}: {
  active: boolean
  onClick: () => void
  count?: number
  color?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex h-7 min-w-0 pointer-coarse:h-9 items-center justify-center gap-1 rounded-full border px-1.5 text-xs transition-[color,background-color,border-color,scale] duration-150 active:scale-[0.97] motion-reduce:active:scale-100",
        active
          ? "border-transparent bg-neutral-600 text-white"
          : "border-sidebar-border bg-background text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      )}
    >
      {color && <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />}
      <span className="truncate" title={typeof children === "string" ? children : undefined}>{children}</span>
      {count !== undefined && <span className="tabular-nums opacity-70">{count}</span>}
    </button>
  )
}

/**
 * How many sixths of a row each chip takes, so every row is full: `most` to a row, and when they don't divide
 * evenly, the rows with one fewer come first (4 is 2 + 2, 5 is 2 + 3).
 */
function widths(count: number, most: 2 | 3) {
  if (count === 1) return [6]
  const rows = Math.ceil(count / most)
  const loose = (rows * most - count) * (most - 1)
  return Array.from({ length: count }, (_, i) => (i < loose ? 6 / (most - 1) : 6 / most))
}

/** Chips in full-width rows of up to three. */
export function ChipRows({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  const chips = Children.toArray(children) as React.ReactElement<{ children: React.ReactNode }>[]
  const wide = widths(chips.length, 3)
  // Three long names don't fit across a narrow sidebar.
  const long = chips.some((c) => typeof c.props.children === "string" && c.props.children.length > 9)
  const narrow = long ? widths(chips.length, 2) : wide
  return (
    <div className="@container" role="group" aria-label={label}>
      <div className={cn("grid grid-cols-6 gap-1.5", className)}>
        {chips.map((chip, i) => (
          <div
            key={chip.key}
            style={{ "--narrow": narrow[i], "--wide": wide[i] } as React.CSSProperties}
            className="grid [grid-column:span_var(--narrow)] @[22rem]:[grid-column:span_var(--wide)]"
          >
            {chip}
          </div>
        ))}
      </div>
    </div>
  )
}

export const FilterChips = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <ChipRows label={label} className="px-3 pt-3 pb-1">
    {children}
  </ChipRows>
)

/** A rating star, in gold. */
export const Star = () => <span className="text-[#f5b301]">★</span>
