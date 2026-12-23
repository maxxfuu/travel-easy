import { Button } from "@/components/ui/button"
import { useSidebar } from "@/components/ui/sidebar"
import { UserAvatar } from "@/components/user-avatar"
import { useUser } from "@/hooks/use-user"
import { t } from "@/lib/i18n"
import { openProfile } from "@/lib/page"

/** The profile picture at the top right of the sidebar. It leads to the profile page. */
export function ProfileButton() {
  const user = useUser()
  const { setOpenMobile } = useSidebar()
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={t("Your account")}
      title={user?.name}
      className="size-10 rounded-full p-0 text-sm pointer-coarse:size-12 pointer-coarse:text-base"
      onClick={() => {
        // On phones the sidebar lies over everything, the profile too.
        setOpenMobile(false)
        openProfile()
      }}
    >
      <UserAvatar user={user} className="size-full" />
    </Button>
  )
}
