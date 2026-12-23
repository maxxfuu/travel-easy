import { useState } from "react"
import { toast } from "sonner"
import { MapPinnedIcon, MoreHorizontalIcon, PencilIcon, Trash2Icon } from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarGroup,
  SidebarGroupAction,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { CollapseChevron, CollapsibleContent } from "@/components/collapsible-section"
import { PlaceNotes } from "@/components/place-notes"
import { PlaceMenuItems } from "@/components/place-menu-items"
import { COLLAPSE_TITLE, useCollapsed } from "@/lib/collapsed"
import { distanceKm, formatDistance } from "@/lib/geo"
import { mealLabel } from "@/lib/meals"
import type { TravelStore } from "@/lib/store"
import type { Category } from "@/lib/types"
import { cn } from "@/lib/utils"
import { t } from "@/lib/i18n"

const OPEN_KEY = "skyhop:open-categories"

export function PlacesView({
  store,
  filter,
  selectedId,
  onSelect,
  onMovePlace,
  onEditNotes,
  onEditCategory,
  onDeleteCategory,
}: {
  store: TravelStore
  filter: string
  selectedId: string | null
  onSelect: (id: string | null) => void
  onMovePlace: (placeId: string, category: Category) => void
  onEditNotes: (placeId: string) => void
  onEditCategory: (c: Category) => void
  onDeleteCategory: (c: Category) => void
}) {
  const { categories, places } = store
  const { collapsed, toggle } = useCollapsed(OPEN_KEY, categories)
  const [draggedId, setDraggedId] = useState<string | null>(null)
  /** Category under the pointer while dragging. */
  const [overId, setOverId] = useState<string | null>(null)
  const dragged = places.find((p) => p.id === draggedId) ?? null
  const endDrag = () => {
    setDraggedId(null)
    setOverId(null)
  }
  const selected = places.find((p) => p.id === selectedId) ?? null
  const visible = filter === "all" ? categories : categories.filter((c) => c.id === filter)

  if (categories.length === 0) {
    return <p className="px-4 py-6 text-center text-sm text-muted-foreground">{t("Create a category to start saving places.")}</p>
  }

  return visible.map((category) => {
    const items = places.filter((p) => p.categoryId === category.id)
    // A category shown on its own is always open.
    const canCollapse = filter === "all"
    const isCollapsed = canCollapse && collapsed.includes(category.id)
    const canDrop = dragged !== null && dragged.categoryId !== category.id
    return (
      <SidebarGroup
        key={category.id}
        data-category-id={category.id}
        className={cn(
          "rounded-lg outline-2 -outline-offset-4 outline-transparent outline-dotted transition-colors",
          canDrop && "outline-foreground/20",
          canDrop && overId === category.id && "bg-sidebar-accent outline-foreground/80",
        )}
        onDragOver={(e) => {
          if (!canDrop) return
          e.preventDefault() // allows dropping here
          e.dataTransfer.dropEffect = "move"
          if (overId !== category.id) setOverId(category.id)
        }}
        onDragLeave={(e) => {
          // Moving between children of the section also fires this; only react to really leaving it.
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverId((id) => (id === category.id ? null : id))
        }}
        onDrop={(e) => {
          if (!canDrop || !dragged) return
          e.preventDefault()
          onMovePlace(dragged.id, category)
          toast.success(t("Moved “{name}” to {category}", { name: dragged.name, category: category.name }))
          endDrag()
        }}
      >
        <SidebarGroupLabel
          render={
            canCollapse ? (
              <button
                type="button"
                onClick={() => toggle(category.id)}
                aria-expanded={!isCollapsed}
                title={t(isCollapsed ? "Show places" : "Hide places")}
              />
            ) : (
              <div />
            )
          }
          className={cn("gap-2 pr-8 text-left", canCollapse && COLLAPSE_TITLE)}
        >
          <span className="size-2 shrink-0 rounded-full" style={{ background: category.color }} />
          <span className="flex min-w-0 items-center gap-1">
            <span className="truncate">{category.name}</span>
            {canCollapse && <CollapseChevron collapsed={isCollapsed} />}
          </span>
        </SidebarGroupLabel>
        <DropdownMenu>
          <DropdownMenuTrigger render={<SidebarGroupAction aria-label={t("{name} options", { name: category.name })} />}>
            <MoreHorizontalIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuItem onClick={() => onEditCategory(category)}>
              <PencilIcon />
              {t("Rename / Recolor")}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" onClick={() => onDeleteCategory(category)}>
              <Trash2Icon />
              {t("Delete category")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <CollapsibleContent collapsed={isCollapsed}>
          <SidebarMenu>
            {items.length === 0 && (
              <li className="flex items-center gap-2 px-2 py-1.5 text-xs text-muted-foreground">
                <MapPinnedIcon className="size-3.5" />
                {t("Nothing saved yet")}
              </li>
            )}
            {items.map((p) => {
              const isSelected = selected?.id === p.id
              const distance = selected && !isSelected ? formatDistance(distanceKm(selected, p)) : null
              return (
                <SidebarMenuItem
                  key={p.id}
                  draggable={visible.length > 1}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move"
                    e.dataTransfer.setData("text/plain", p.name)
                    setDraggedId(p.id)
                  }}
                  onDragEnd={endDrag}
                  className={cn("transition-opacity duration-150", draggedId === p.id && "opacity-50")}
                >
                  <SidebarMenuButton
                    size="lg"
                    isActive={isSelected}
                    onClick={() => onSelect(isSelected ? null : p.id)}
                    className="h-auto py-2"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{p.name}</span>
                        {mealLabel(p, category) && (
                          <span className="shrink-0 rounded-full border border-sidebar-border px-1.5 text-[0.6875rem] text-muted-foreground">
                            {mealLabel(p, category)}
                          </span>
                        )}
                        {distance && (
                          <span
                            className="ml-auto shrink-0 text-[0.6875rem] text-muted-foreground tabular-nums group-hover/menu-item:hidden"
                            title={t("Straight-line distance from {name}", { name: selected!.name })}
                          >
                            {distance}
                          </span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{p.address}</span>
                      {p.notes && <PlaceNotes notes={p.notes} />}
                    </span>
                  </SidebarMenuButton>
                  <DropdownMenu>
                    <DropdownMenuTrigger render={<SidebarMenuAction showOnHover aria-label={t("{name} options", { name: p.name })} />}>
                      <MoreHorizontalIcon />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent side="right" align="start" className="w-52">
                      <PlaceMenuItems place={p} store={store} onMovePlace={onMovePlace} onEditNotes={onEditNotes} />
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        variant="destructive"
                        onClick={() => {
                          if (isSelected) onSelect(null)
                          store.deletePlace(p.id)
                        }}
                      >
                        <Trash2Icon />
                        {t("Delete place")}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </SidebarMenuItem>
              )
            })}
          </SidebarMenu>
        </CollapsibleContent>
      </SidebarGroup>
    )
  })
}
