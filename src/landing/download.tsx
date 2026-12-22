import { useEffect, useRef } from "react"
import { Separator } from "@/components/ui/separator"
import { msg, t, useLang } from "@/lib/i18n"
import { DownloadButton } from "./download-button"
import { Footer, ICON, Nav, Notices } from "./frame"
import { Sky } from "./sky"
import { COMPUTER, MAC_APP, shouldStart, type Computer } from "./system"

const ALL: Computer[] = ["mac", "windows", "linux"]
/** x86-64, x64 and AMD64 are the same thing: each goes by the name its own users know. */
const NEEDS = {
  mac: { processors: msg("Apple silicon (ARM64) or Intel (x86-64)"), system: msg("macOS 13.3 or later") },
  windows: { processors: msg("x64 (Intel or AMD) or ARM64"), system: msg("Windows 10 or later") },
  linux: { processors: msg("x86-64 (AMD64) or ARM64"), system: msg("Recent 64-bit distributions") },
}
/** What macOS asks for until Apple has checked the app. The names are the ones macOS uses. */
const MAC_STEPS = [
  [msg("Move it to Applications"), msg("Open SkyHop.dmg from your downloads, and drag SkyHop onto the Applications folder.")],
  [msg("Try to open it"), msg("Open SkyHop from Applications. Your Mac says it can't check the app. Press Done, not Move to Trash.")],
  [msg("Allow it"), msg("Open System Settings, then Privacy & Security. Scroll down to Security, and press Open Anyway next to SkyHop.")],
  [msg("Confirm"), msg("Press Open Anyway once more, and enter your Mac's password. After that, SkyHop opens like any other app.")],
] as const

/** Theirs comes first. */
const ORDER = COMPUTER ? [COMPUTER, ...ALL.filter((c) => c !== COMPUTER)] : ALL

export function Download() {
  const lang = useLang()
  useEffect(() => {
    document.title = `${t("Download")} – SkyHop`
  }, [lang])
  const steps = useRef<HTMLElement>(null)
  const showSteps = () => steps.current?.scrollIntoView({ block: "center" })
  useEffect(() => {
    if (!shouldStart()) return
    showSteps()
    // It's a file, so the page stays.
    location.assign(MAC_APP)
  }, [])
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
              <DownloadButton computer={computer} className="w-full" onDownload={showSteps} />
              <div className="text-sm max-sm:text-center">
                <p className="font-semibold">{t(NEEDS[computer].processors)}</p>
                <p className="mt-0.5 text-muted-foreground">{t(NEEDS[computer].system)}</p>
              </div>
            </li>
          ))}
        </ul>
        <Separator className="mt-4 max-w-xl" />
        <section ref={steps} aria-labelledby="mac-steps" className="w-full max-w-xl pt-10 text-left">
          <h2 id="mac-steps" className="text-lg font-semibold tracking-tight">{t("Installing it on a Mac")}</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{t("Apple hasn't checked SkyHop yet, so the first time, your Mac asks you to allow it.")}</p>
          <ol className="mt-7 grid gap-6">
            {MAC_STEPS.map(([title, how], i) => (
              <li key={title} className="grid grid-cols-[1.75rem_1fr] gap-x-4 text-sm">
                <span aria-hidden className="grid size-7 place-items-center rounded-full bg-primary/10 font-semibold text-primary tabular-nums">{i + 1}</span>
                <div className="pt-1">
                  <h3 className="font-semibold">{t(title)}</h3>
                  <p className="mt-1 leading-relaxed text-muted-foreground">{t(how)}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <Footer />
      <Notices />
    </div>
  )
}
