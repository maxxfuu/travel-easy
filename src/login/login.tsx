import { useEffect, useRef, useSyncExternalStore } from "react"
import { LoginForm } from "@/components/login-form"
import { cn } from "@/lib/utils"
import { DaySky, SunsetSky } from "./skies"

const watch = (changed: () => void) => {
  addEventListener("hashchange", changed)
  return () => removeEventListener("hashchange", changed)
}
const readMode = () => (location.hash === "#signup" ? "signup" : "login")

/** There are no accounts yet, so every way in leads to the planner. */
const enter = () => location.assign("/app")

/**
 * Log in on the left beside a blue sky, sign up on the right beside a sunset. The skies stay put, each in its own
 * half: the form slides across in front, covering one and uncovering the other. On phones the sky is above the form.
 */
export function Login() {
  // Part of the address, so Back returns to the other form.
  const mode = useSyncExternalStore(watch, readMode)
  const signup = mode === "signup"
  const panel = useRef<HTMLDivElement>(null)
  const before = useRef(mode)
  useEffect(() => {
    document.title = `${signup ? "Sign up" : "Log in"} – Travel Easy`
    if (before.current === mode) return
    before.current = mode
    // Carry on from the new form. Its title rather than a field, which would open a phone's keyboard.
    panel.current?.querySelector<HTMLElement>("form:not([inert] *) h1")?.focus({ preventScroll: true })
  }, [mode, signup])

  return (
    <div className="relative isolate min-h-svh overflow-x-clip bg-background">
      <DaySky shown={!signup} />
      <SunsetSky shown={signup} />
      <main
        ref={panel}
        className={cn(
          "auth-slide relative flex min-h-svh flex-col gap-4 p-6 md:p-10 lg:w-1/2 lg:bg-background lg:shadow-2xl lg:shadow-black/20",
          signup && "lg:translate-x-full",
        )}
      >
        <a href="/" className="flex items-center gap-2 self-center font-semibold tracking-tight max-lg:text-white max-lg:text-shadow-sm lg:self-start">
          <img src="/app-icon.svg" alt="" width={28} height={28} /> Travel Easy
        </a>
        <div className="grid flex-1 items-center justify-items-center max-lg:pt-24">
          {(["login", "signup"] as const).map((m) => (
            <div
              key={m}
              inert={m !== mode}
              className={cn(
                "col-start-1 row-start-1 w-full max-w-xs transition-opacity motion-reduce:transition-none",
                // The old form is gone before the new one shows, so they never overlap.
                m === mode ? "opacity-100 delay-150 duration-250 ease-out" : "opacity-0 duration-150 ease-out",
              )}
            >
              <LoginForm mode={m} onContinue={enter} />
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
