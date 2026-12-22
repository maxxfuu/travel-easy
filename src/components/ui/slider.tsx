import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { cn } from "@/lib/utils"

/** `labels` names each handle for screen readers; one handle is drawn per label. */
function Slider({ className, labels, ...props }: SliderPrimitive.Root.Props<readonly number[]> & { labels: string[] }) {
  return (
    <SliderPrimitive.Root data-slot="slider" className={cn("w-full", className)} {...props}>
      <SliderPrimitive.Control className="flex h-6 w-full touch-none items-center px-2 select-none pointer-coarse:h-9">
        <SliderPrimitive.Track className="relative h-1 w-full rounded-full bg-input">
          <SliderPrimitive.Indicator className="rounded-full bg-primary" />
          {labels.map((label, i) => (
            <SliderPrimitive.Thumb
              key={label}
              index={i}
              getAriaLabel={() => label}
              className="size-4 cursor-grab rounded-full border border-border bg-background shadow-md transition-[box-shadow] duration-150 after:absolute after:-inset-2 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 data-dragging:cursor-grabbing pointer-coarse:size-5"
            />
          ))}
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
