import { useEffect, useSyncExternalStore } from "react"
import { getMe } from "@/lib/api"
import type { User } from "@shared/api"

// Kept outside the components: the sidebar and the profile page show the same person.
let current: User | null = null
let loading = false
const listeners = new Set<() => void>()
const listen = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}

function setUser(user: User) {
  current = user
  listeners.forEach((changed) => changed())
}

export const changeUser = (changes: Partial<User>) => current && setUser({ ...current, ...changes })

async function loadUser() {
  if (current || loading) return
  loading = true
  try {
    setUser((await getMe()).user)
  } catch {
    // Offline: tried again when the profile opens, or the connection is back.
  }
  loading = false
}

/** Who is logged in. Null until it's known. */
export function useUser() {
  const user = useSyncExternalStore(listen, () => current)
  useEffect(() => {
    const load = () => void loadUser()
    load()
    addEventListener("online", load)
    return () => removeEventListener("online", load)
  }, [])
  return user
}
