import { useEffect, useState, useSyncExternalStore } from "react"
import { LogOutIcon, UserIcon } from "lucide-react"
import { toast } from "sonner"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DeleteAccountDialog, ProfileDialog, UserAvatar } from "@/components/profile-dialog"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { getMe } from "@/lib/api"
import { authClient, failureOf, failureText } from "@/lib/auth-client"
import { t } from "@/lib/i18n"
import { flushAndClear, USER_KEY } from "@/lib/sync"
import type { User } from "@shared/api"
import { forgetChats } from "@/lib/sky-chat"

// Kept outside the component: on phones the sidebar is made anew each time it opens.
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
async function loadUser() {
  if (current || loading) return
  loading = true
  try {
    setUser((await getMe()).user)
  } catch {
    // Offline: tried again when the menu opens.
  }
  loading = false
}

function useUser() {
  const user = useSyncExternalStore(listen, () => current)
  useEffect(() => void loadUser(), [])
  return user
}

/** The profile picture at the top right of the sidebar: their profile, and logging out. */
export function UserMenu() {
  const user = useUser()
  const [dialog, setDialog] = useState<"profile" | "delete" | "unsaved" | null>(null)
  const [leaving, setLeaving] = useState(false)
  const show = (name: NonNullable<typeof dialog>) => (open: boolean) => setDialog((d) => (open ? name : d === name ? null : d))

  const signOut = async () => {
    const failure = await failureOf(authClient.signOut())
    if (!failure) {
      forgetChats()
      return location.replace("/login")
    }
    setLeaving(false)
    toast.error(t("Couldn't log out"), { description: failureText(failure) })
  }
  const logOut = async () => {
    if (leaving) return
    setLeaving(true)
    // Usually instant; on a bad connection it can take ten seconds.
    const slow = setTimeout(() => toast.loading(t("Saving your changes…"), { id: "logging-out" }), 500)
    const saved = await flushAndClear().catch(() => false)
    clearTimeout(slow)
    toast.dismiss("logging-out")
    if (saved) return signOut()
    setLeaving(false)
    setDialog("unsaved")
  }

  const forget = () => {
    // Changes still waiting to be sent have nowhere to go now.
    for (const key of Object.keys(localStorage)) if (key === USER_KEY || key.startsWith(`skyhop:outbox:${user?.id}:`)) localStorage.removeItem(key)
    forgetChats()
    location.replace("/")
  }

  return (
    <>
      <DropdownMenu onOpenChange={(open) => open && void loadUser()}>
        <DropdownMenuTrigger
          render={<Button variant="ghost" size="icon" aria-label={t("Your account")} title={user?.name} className="size-10 rounded-full p-0 text-sm pointer-coarse:size-12 pointer-coarse:text-base" />}
        >
          <UserAvatar user={user} className="size-full" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 max-w-(--available-width)">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="py-1.5">
              <span className="block truncate text-sm text-popover-foreground">{user?.name ?? t("Your account")}</span>
              {user && <span className="block truncate font-normal">{user.email}</span>}
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="pointer-coarse:min-h-10" disabled={!user} onClick={() => setDialog("profile")}>
            <UserIcon />
            {t("Profile")}
          </DropdownMenuItem>
          <DropdownMenuItem className="pointer-coarse:min-h-10" disabled={leaving} onClick={() => void logOut()}>
            <LogOutIcon />
            {t("Log out")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      {user && (
        <ProfileDialog
          open={dialog === "profile"}
          onOpenChange={show("profile")}
          user={user}
          onChange={(changes) => current && setUser({ ...current, ...changes })}
          onDelete={() => setDialog("delete")}
        />
      )}
      <DeleteAccountDialog open={dialog === "delete"} onOpenChange={show("delete")} onDeleted={forget} />
      <ConfirmDialog
        open={dialog === "unsaved"}
        onOpenChange={show("unsaved")}
        title={t("Log out before everything is saved?")}
        description={t("Some changes haven't reached your account yet. They stay in this browser and are saved the next time you log in here.")}
        confirmLabel={t("Log out")}
        onConfirm={() => void signOut()}
      />
    </>
  )
}
