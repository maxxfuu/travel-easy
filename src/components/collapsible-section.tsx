import { ChevronDownIcon } from "lucide-react"
import { SidebarGroupContent } from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

export function CollapseChevron({ collapsed }: { collapsed: boolean }) {
  return (
    <ChevronDownIcon
      className={cn(
        "size-3.5! text-muted-foreground transition-transform duration-200 ease-drawer motion-reduce:transition-none",
        collapsed && "-rotate-90",
      )}
    />
  )
}

/** The part of a sidebar section that slides shut. */
export function CollapsibleContent({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  return (
    <div
      inert={collapsed}
      className={cn(
        "grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-200 ease-drawer motion-reduce:transition-none",
        collapsed && "grid-rows-[0fr] opacity-0",
      )}
    >
      <SidebarGroupContent className="min-h-0 overflow-hidden">{children}</SidebarGroupContent>
    </div>
  )
}
