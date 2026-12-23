import { toast } from "sonner"
import { AppleLogo, WindowsLogo } from "@/components/logos"
import { Button } from "@/components/ui/button"
import { msg, t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import linux from "./logos/linux.svg"
import type { Computer } from "./system"

const DOWNLOADS = {
  mac: { text: msg("Download for Mac"), logo: <AppleLogo className="-mt-0.5" /> },
  windows: { text: msg("Download for Windows"), logo: <WindowsLogo /> },
  linux: { text: msg("Download for Linux"), logo: <img src={linux} alt="" className="-my-1 size-5" /> },
}

/** There are no apps to download yet. One toast, however often it's pressed. */
export function DownloadButton({ computer, className }: { computer: Computer; className?: string }) {
  const { text, logo } = DOWNLOADS[computer]
  return (
    // The deeper blue in both themes, as the logos in their own colours would fade into the lighter one.
    <Button
      size="lg"
      className={cn("rounded-full px-4 dark:bg-[#0070e0] dark:text-white dark:hover:bg-[#0070e0]/85", className)}
      onClick={() => toast.info(t("Coming Soon!"), { id: "download" })}
    >
      {logo} {t(text)}
    </Button>
  )
}
