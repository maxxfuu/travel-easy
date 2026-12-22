import type { ComponentProps } from "react"
import { SearchPanel } from "@/components/search-panel"
import { suggestPlaces } from "@/lib/geo"

/** SearchPanel backed by OpenStreetMap data, used when no Google key is configured. */
export function OsmSearchPanel(props: Omit<ComponentProps<typeof SearchPanel>, "suggest" | "source">) {
  return <SearchPanel {...props} suggest={suggestPlaces} source="osm" />
}
