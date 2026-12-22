import type { ComponentProps } from "react"
import { SearchPanel } from "@/components/search-panel"
import { useGooglePlacesSearch } from "@/lib/google-search"

/** SearchPanel backed by Google Places autocomplete. Must render inside <APIProvider>. */
export function GoogleSearchPanel(props: Omit<ComponentProps<typeof SearchPanel>, "suggest" | "source">) {
  const { suggest } = useGooglePlacesSearch()
  return <SearchPanel {...props} suggest={suggest} source="google" />
}
