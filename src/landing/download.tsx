import { useEffect } from "react"
import { msg, t, useLang } from "@/lib/i18n"
import { DownloadButton } from "./download-button"
import { Footer, ICON, Nav, Notices } from "./frame"
import { Sky } from "./sky"
import { COMPUTER, type Computer } from "./system"

const ALL: Computer[] = ["mac", "windows", "linux"]
/** x86-64, x64 and AMD64 are the same thing: each goes by the name its own users know. */
const NEEDS = {
  mac: { processors: msg("Apple silicon (ARM64) or Intel (x86-64)"), system: msg("macOS 13.3 or later") },
  windows: { processors: msg("x64 (Intel or AMD) or ARM64"), system: msg("Windows 10 or later") },
  linux: { processors: msg("x86-64 (AMD64) or ARM64"), system: msg("Recent 64-bit distributions") },
}
/** Theirs comes first. */
const ORDER = COMPUTER ? [COMPUTER, ...ALL.filter((c) => c !== COMPUTER)] : ALL

export function Download() {
  const lang = useLang()
  useEffect(() => {
    document.title = `${t("Download")} – SkyHop`
  }, [lang])
  return (
    <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip bg-background">
      <Sky />
      <Nav />
      <main className="flex flex-1 flex-col items-center px-4 pt-16 pb-24 text-center transition-[opacity,translate] duration-500 ease-out sm:pt-20 starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0">
        <img className="rounded-2xl shadow-lg shadow-primary/30" src={ICON} alt="" width={68} height={68} />
        <h1 className="mt-7 text-4xl font-bold tracking-tighter sm:text-5xl">{t("Download SkyHop")}</h1>
        <p className="mt-2.5 text-xl font-semibold tracking-tight text-muted-foreground sm:text-2xl">{t("For Mac, Windows and Linux.")}</p>
        <ul className="mt-10 grid w-full max-w-xl divide-y text-left">
          {ORDER.map((computer) => (
            <li key={computer} className="grid items-center gap-x-10 gap-y-3 py-6 sm:grid-cols-[14.5rem_1fr]">
              <DownloadButton computer={computer} className="w-full justify-start max-sm:justify-center" />
              <div className="text-sm max-sm:text-center">
                <p className="font-semibold">{t(NEEDS[computer].processors)}</p>
                <p className="mt-0.5 text-muted-foreground">{t(NEEDS[computer].system)}</p>
              </div>
            </li>
          ))}
        </ul>
      </main>
      <Footer />
      <Notices />
    </div>
  )
}
