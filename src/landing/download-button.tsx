import { toast } from "sonner"
import { AppleLogo, WindowsLogo } from "@/components/logos"
import { Button } from "@/components/ui/button"
import { msg, t } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import linux from "./logos/linux.svg"
import { MAC_APP, startOnArrival, type Computer } from "./system"

const DOWNLOADS = {
  mac: { text: msg("Download for Mac"), logo: <AppleLogo className="-mt-0.5" /> },
  windows: { text: msg("Download for Windows"), logo: <WindowsLogo /> },
  linux: { text: msg("Download for Linux"), logo: <img src={linux} alt="" className="-my-1 size-5" /> },
}

type Props = { computer: Computer; className?: string; /** On the download page itself: what else pressing it does. */ onDownload?: () => void }

/** Elsewhere, the Mac's button leads to the download page, which starts the download and shows how to install it. */
export function DownloadButton({ computer, className, onDownload }: Props) {
  const { text, logo } = DOWNLOADS[computer]
  // The deeper blue in both themes, as the logos in their own colours would fade into the lighter one.
  const look = { size: "lg", className: cn("rounded-full px-4 dark:bg-[#0070e0] dark:text-white dark:hover:bg-[#0070e0]/85", className) } as const
  const label = (
    <>
      {logo} {t(text)}
    </>
  )
  if (computer === "mac") {
    const link = onDownload ? <a href={MAC_APP} onClick={onDownload} /> : <a href="/download" onClick={startOnArrival} />
    return (
      <Button {...look} nativeButton={false} render={link}>
        {label}
      </Button>
    )
  }
  return (
    // Until there are apps to link to. One toast, however often it's pressed.
    <Button {...look} onClick={() => toast.info(t("Coming Soon!"), { id: "download" })}>
      {label}
    </Button>
  )
}
