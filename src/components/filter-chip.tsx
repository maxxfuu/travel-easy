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
        "inline-flex h-7 pointer-coarse:h-9 pointer-coarse:px-3 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-[color,background-color,border-color,scale] duration-150 active:scale-[0.97] motion-reduce:active:scale-100",
        active
          ? "border-transparent bg-sidebar-primary text-sidebar-primary-foreground"
          : "border-sidebar-border bg-background text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      )}
    >
      {color && <span className="size-2 rounded-full" style={{ background: color }} />}
      <span className="max-w-28 truncate">{children}</span>
      {count !== undefined && <span className="tabular-nums opacity-60">{count}</span>}
    </button>
  )
}

export function FilterChips({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap gap-1.5 px-3 pt-3 pb-1" role="group" aria-label={label}>
      {children}
    </div>
  )
}
