import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useSidebar } from "@/components/ui/sidebar"
import { UserAvatar } from "@/components/user-avatar"
import { useUser } from "@/hooks/use-user"
import { t } from "@/lib/i18n"
import { useAccess } from "@/lib/library"
import { openProfile } from "@/lib/page"
import { PLAN_NAMES } from "@/lib/plans"

/** Who is logged in and their plan, at the bottom of the sidebar. It leads to their profile and settings. */
export function ProfileButton() {
  const user = useUser()
  // Null until the plans start.
  const plan = useAccess()?.plan
  const planName = plan && t(PLAN_NAMES[plan])
  const { setOpenMobile } = useSidebar()
  return (
    <Button
      variant="ghost"
      aria-label={user ? `${t("Your account")}: ${[user.name, user.email, planName].filter(Boolean).join(", ")}` : t("Your account")}
      title={user ? `${user.name}\n${user.email}` : undefined}
      className="h-12 w-full justify-start gap-2.5 px-2 text-left pointer-coarse:h-14"
      onClick={() => {
        // On phones the sidebar lies over everything, the profile too.
        setOpenMobile(false)
        openProfile()
      }}
    >
      <UserAvatar user={user} className="size-8 text-xs" />
      <span className="grid min-w-0 flex-1 leading-tight">
        <span className="flex min-w-0 items-center gap-1.5">
          <span className="truncate font-medium">{user?.name ?? t("Your account")}</span>
          {planName && <Badge variant={plan === "free" ? "secondary" : "default"} className="h-4 px-1.5 text-[0.625rem]">{planName}</Badge>}
        </span>
        <span className="truncate text-xs font-normal text-muted-foreground">{user?.email}</span>
      </span>
    </Button>
  )
}
