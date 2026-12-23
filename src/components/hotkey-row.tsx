import { useEffect, useId, useRef, useState } from "react"
import { RotateCcwIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Kbd, KbdGroup } from "@/components/ui/kbd"
import { keysOf, pressed, problemWith, setHotkey, useHotkeys, USUAL, type Action } from "@/lib/hotkeys"
import { msg, t, type Message } from "@/lib/i18n"
import { cn } from "@/lib/utils"

export const HOTKEY_NAMES: Record<Action, Message> = {
  sidebar: msg("Show or hide the sidebar"),
  previous: msg("Previous stop"),
  next: msg("Next stop"),
}

/** A shortcut, and a button that takes the next keys pressed as the new one. */
export function HotkeyRow({ action }: { action: Action }) {
  const combo = useHotkeys()[action]
  const [listening, setListening] = useState(false)
  const [error, setError] = useState<string>()
  const button = useRef<HTMLButtonElement>(null)
  const id = useId()
  const name = t(HOTKEY_NAMES[action])
  // Safari doesn't focus a button that's clicked, and the keys go to whatever has focus.
  useEffect(() => {
    if (listening) button.current?.focus()
  }, [listening])

  const choose = (next: string) => {
    const problem = problemWith(action, next)
    if (problem) return setError(problem === "reserved" ? t("Your browser needs that one. Try another.") : t("Already used for “{name}”.", { name: t(HOTKEY_NAMES[problem.usedFor]) }))
    setHotkey(action, next)
    setError(undefined)
    setListening(false)
  }

  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
      <span className="text-sm font-medium">{name}</span>
      <div className="flex items-center gap-1">
        {combo !== USUAL[action] && !listening && (
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground"
            aria-label={t("Reset “{name}”", { name })}
            title={t("Reset")}
            onClick={() => {
              choose(USUAL[action])
              button.current?.focus()
            }}
          >
            <RotateCcwIcon />
          </Button>
        )}
        <Button
          ref={button}
          variant="outline"
          aria-label={listening ? t("Press the new keys for “{name}”", { name }) : t("Change “{name}”, now {keys}", { name, keys: keysOf(combo).join(" ") })}
          aria-describedby={error ? id : undefined}
          className={cn("min-w-28", listening && "border-ring ring-3 ring-ring/30")}
          onClick={() => {
            setError(undefined)
            setListening(true)
          }}
          onBlur={() => {
            setListening(false)
            setError(undefined)
          }}
          onKeyDown={(e) => {
            if (!listening || e.key === "Tab") return
            // Not for the button, nor for what the keys do now.
            e.preventDefault()
            e.stopPropagation()
            if (e.key === "Escape") {
              setError(undefined)
              return setListening(false)
            }
            const next = pressed(e.nativeEvent)
            if (next && !e.repeat) choose(next)
          }}
          // Space presses a button when it's let go.
          onKeyUp={(e) => listening && e.preventDefault()}
        >
          {listening ? (
            <span className="text-muted-foreground">{t("Press keys…")}</span>
          ) : (
            <KbdGroup>
              {keysOf(combo).map((k) => (
                <Kbd key={k}>{k}</Kbd>
              ))}
            </KbdGroup>
          )}
        </Button>
      </div>
      <p id={id} role="status" className="basis-full text-right text-xs text-destructive empty:hidden">
        {error}
      </p>
    </div>
  )
}
