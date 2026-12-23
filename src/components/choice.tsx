import { cn } from "@/lib/utils"

/** A few options side by side, one of them chosen. The pill behind it glides to the next. */
export function Choice<T extends string>({ label, name, value, options, onChange }: { label: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  const at = options.findIndex((o) => o.value === value)
  return (
    <div role="radiogroup" aria-label={label} className="relative isolate grid shrink-0 auto-cols-fr grid-flow-col rounded-lg bg-muted p-[3px] max-sm:w-full">
      <span
        aria-hidden
        className="absolute inset-y-[3px] left-[3px] -z-10 rounded-md bg-background shadow-[0_1px_2px_rgb(0_0_0/0.08),0_2px_6px_rgb(0_0_0/0.06)] ring-1 ring-black/4 transition-[translate] duration-250 ease-drawer in-data-arrow-keys:transition-none motion-reduce:transition-none dark:bg-foreground/18"
        style={{ width: `calc((100% - 6px) / ${options.length})`, translate: `${at * 100}% 0` }}
      />
      {options.map((o) => (
        <label
          key={o.value}
          className={cn(
            "flex h-7 cursor-pointer items-center justify-center rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors duration-200 has-focus-visible:ring-3 has-focus-visible:ring-ring/50 pointer-coarse:h-9",
            o.value === value ? "text-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="sr-only" />
          {o.label}
        </label>
      ))}
    </div>
  )
}
