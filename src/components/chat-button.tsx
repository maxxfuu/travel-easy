import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { flushSync } from "react-dom"
import { ArrowUpIcon, Loader2Icon, PlusIcon, SparklesIcon } from "lucide-react"
import { LIMITS } from "@shared/api"
import { toast } from "sonner"
import { ChatFiles, toChatFile, type ChatFile } from "@/components/chat-files"
import { ChatHistory } from "@/components/chat-history"
import { SkyChat } from "@/components/sky-chat"
import { Button } from "@/components/ui/button"
import { PromptInput, PromptInputAction, PromptInputActions, PromptInputTextarea } from "@/components/ui/prompt-input"
import type { SkyState } from "@/hooks/use-sky"
import { errorText } from "@/lib/api"
import { ACCEPT } from "@/lib/chat-files"
import { msg, t, tr, useLang } from "@/lib/i18n"
import { onTouch } from "@/lib/keyboard"
import { stillness } from "@/lib/look"
import { isWelcome, setWelcome } from "@/lib/starter"

/** Room it takes at the bottom of the map. */
export const CHAT_BUTTON_HEIGHT = 34

/** A mouse only passing over it shouldn't open it, and one slipping off for a moment shouldn't close it. */
const OPEN_MS = 80
const CLOSE_MS = 250
/** After the map has shown where they are. */
const WELCOME_MS = 1200
/** The card of a spot on the map, which belongs to the answer. */
const CARD = "[data-spot-card], .leaflet-popup, .gm-style-iw-c"
/** Asked with one press, as writing on a phone hides half the map. */
const IDEAS = [msg("Where do the locals eat?"), msg("What's popular right now?"), msg("What shouldn't I miss?")]

/**
 * A half circle rising from the bottom edge of the map, that grows into a box for writing to Sky, the AI.
 * A mouse opens it by hovering, a finger or the keyboard by pressing.
 */
export function ChatButton({ sky }: { sky: SkyState }) {
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState("")
  const [files, setFiles] = useState<ChatFile[]>([])
  const root = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const timer = useRef(0)
  /** The list of past chats is open. It lies outside the box, but belongs to it. */
  const choosing = useRef(false)

  /** Someone writing, choosing or using the keyboard keeps it open wherever the mouse goes. */
  const inUse = () => {
    const at = document.activeElement
    // Reading or saving a spot shouldn't put away the answer it's from.
    if (sky.selected) return true
    return choosing.current || (!!at && !!root.current?.contains(at) && (at instanceof HTMLTextAreaElement || at.matches(":focus-visible")))
  }
  const later = (next: boolean, ms: number) => {
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => (next || !inUse()) && setOpen(next), ms)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  // The box grows with what's written in it.
  useLayoutEffect(() => {
    const observer = new ResizeObserver(() => root.current?.style.setProperty("--chat-height", `${content.current!.offsetHeight + 2}px`))
    observer.observe(content.current!)
    return () => observer.disconnect()
  }, [])

  // What's written stays for next time.
  useEffect(() => {
    if (!open) return
    const press = (e: PointerEvent) => {
      const at = e.target as Element
      if (!choosing.current && !root.current?.contains(at) && !at.closest(CARD)) setOpen(false)
    }
    document.addEventListener("pointerdown", press, true)
    return () => document.removeEventListener("pointerdown", press, true)
  }, [open])

  const write = () => content.current?.querySelector("textarea")?.focus({ preventScroll: true })
  /** Stays in the box without bringing up a phone's keyboard. */
  const rest = () => content.current?.focus({ preventScroll: true })
  // Someone who came for a place on the landing page finds it open, as if they had pressed it.
  useEffect(() => {
    if (!isWelcome()) return
    const timer = window.setTimeout(() => {
      setWelcome(false)
      flushSync(() => setOpen(true))
      // A phone's keyboard would cover the trip.
      if (!onTouch()) write()
    }, WELCOME_MS)
    return () => clearTimeout(timer)
  }, [])
  const working = !!sky.step
  const canSend = !!text.trim() && !working
  const remove = (gone: ChatFile) => {
    if (gone.url) URL.revokeObjectURL(gone.url)
    setFiles((all) => all.filter((f) => f !== gone))
  }
  const add = (picked: File[]) => {
    if (files.length + picked.length > LIMITS.files) toast.info(t("Up to {count} files at a time", { count: LIMITS.files }), { id: "chat" })
    const added = picked.slice(0, LIMITS.files - files.length).map(toChatFile)
    setFiles((all) => [...all, ...added])
    for (const f of added) {
      f.ready.catch((e: unknown) => {
        remove(f)
        toast.error(t("Couldn't add {name}", { name: f.file.name }), { description: tr(errorText(e)) })
      })
    }
  }
  const send = async () => {
    if (!canSend) return
    const ready = await Promise.all(files.map((f) => f.ready)).catch(() => null)
    // One couldn't be read, which was already said.
    if (!ready) return
    if (ready.reduce((sum, f) => sum + f.data.length, 0) > LIMITS.filesLength) {
      toast.error(t("Those files are too big together. Remove one."), { id: "chat" })
      return
    }
    void sky.ask(
      text.trim(),
      ready,
      files.map((f) => f.file.name),
    )
    setText("")
    files.forEach(remove)
    // On a phone the keyboard goes, so the answer and the map show.
    if (onTouch()) rest()
  }
  const idle = sky.turns.length === 0 && !text && files.length === 0 && !working

  return (
    <div
      ref={root}
      data-open={open || undefined}
      data-rides-keyboard
      className="map-chat"
      onPointerEnter={(e) => e.pointerType === "mouse" && later(true, OPEN_MS)}
      onPointerLeave={(e) => e.pointerType === "mouse" && later(false, CLOSE_MS)}
      onBlur={(e) => {
        // Tabbed on to something else. Without a target, it's only the window that was left.
        if (!choosing.current && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget) && !e.relatedTarget.closest(CARD)) setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open || choosing.current || e.nativeEvent.isComposing) return
        clearTimeout(timer.current)
        flushSync(() => setOpen(false))
        button.current?.focus({ preventScroll: true })
      }}
    >
      <div className="chat-shape">
        <div className="chat-clip">
          <div ref={content} tabIndex={-1} inert={!open} className="chat-content outline-none">
            <SkyChat
              sky={{
                ...sky,
                select: (id) => {
                  // A phone has no room for both the answer and the spot's card.
                  if (matchMedia("(width < 40rem)").matches) {
                    clearTimeout(timer.current)
                    setOpen(false)
                  }
                  sky.select(id)
                },
              }}
            />
            {idle && (
              <ul aria-label={t("Ideas to ask")} className="chat-ideas hidden gap-1.5 overflow-x-auto px-3 pt-3 pointer-coarse:flex">
                {IDEAS.map((idea) => (
                  <li key={idea} className="shrink-0">
                    <button
                      type="button"
                      className="rounded-full border border-border px-3 py-2 text-xs whitespace-nowrap outline-none transition-colors duration-150 active:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                      onClick={() => {
                        void sky.ask(t(idea), [], [])
                        rest()
                      }}
                    >
                      {t(idea)}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <PromptInput value={text} onValueChange={setText} onSubmit={() => void send()} maxHeight={160} className="chat-row rounded-none border-0 bg-transparent shadow-none">
              <ChatFiles
                files={files}
                onRemove={(gone) => {
                  remove(gone)
                  write()
                }}
              />
              <div className="chat-field relative">
                <PromptInputTextarea aria-label={t("Message Sky")} className="px-2 py-2 max-sm:min-h-14 md:text-sm dark:bg-transparent" />
                {open && !text && <TypedHints key={lang} />}
                {/* A phone's one row has no room for those. */}
                {!text && (
                  <span aria-hidden className="chat-ask pointer-events-none absolute inset-x-2 top-2 truncate text-muted-foreground">
                    {t("Ask Sky")}
                  </span>
                )}
              </div>
              <PromptInputActions className="chat-actions justify-between pt-1">
                <div className="chat-tools flex gap-1">
                  <input
                    ref={picker}
                    type="file"
                    multiple
                    hidden
                    accept={ACCEPT}
                    onChange={(e) => {
                      add(Array.from(e.target.files ?? []))
                      // So the same one can be picked again after it's removed.
                      e.target.value = ""
                    }}
                  />
                  <PromptInputAction tooltip={t("Add images and files")}>
                    <Button
                      variant="outline"
                      size="icon"
                      className="chat-plus rounded-full pointer-coarse:size-10"
                      aria-label={t("Add images and files")}
                      onClick={() => {
                        // Keeps the box open while choosing, and ready for writing after.
                        write()
                        picker.current?.click()
                      }}
                    >
                      <PlusIcon />
                    </Button>
                  </PromptInputAction>
                  <ChatHistory
                    sky={sky}
                    onOpenChange={(next) => {
                      choosing.current = next
                      if (!next && !root.current?.matches(":hover")) later(false, CLOSE_MS)
                    }}
                    onPick={() => {
                      clearTimeout(timer.current)
                      // On phones that would bring up the keyboard, over what they came to read.
                      if (!onTouch()) write()
                    }}
                  />
                </div>
                <PromptInputAction tooltip={t("Send")}>
                  <Button size="icon" className="rounded-full pointer-coarse:size-10" aria-label={t("Send")} disabled={!canSend} onClick={() => void send()}>
                    {working ? <Loader2Icon className="animate-spin motion-reduce:animate-none" /> : <ArrowUpIcon />}
                  </Button>
                </PromptInputAction>
              </PromptInputActions>
            </PromptInput>
          </div>
          <button
            ref={button}
            type="button"
            inert={open}
            aria-label={t("Chat with Sky")}
            aria-expanded={open}
            className="chat-button"
            onClick={() => {
              clearTimeout(timer.current)
              flushSync(() => setOpen(true))
              // A phone's keyboard only comes when they press where the text goes. Until then the map shows.
              if (onTouch()) rest()
              else write()
            }}
          >
            {working ? <Loader2Icon className="size-4.5 animate-spin motion-reduce:animate-none" /> : <SparklesIcon className="size-4.5" />}
          </button>
        </div>
        <div aria-hidden className="chat-metal" />
      </div>
    </div>
  )
}

const TYPE_MS = 42
const ERASE_MS = 18
const DOT_MS = 320
const READ_MS = 1500

/**
 * Things to ask, typed out one after another where the text will go: the words, then three slow dots, then back to
 * where the next one differs. Not a real placeholder, which a screen reader would read out at every letter.
 */
function TypedHints() {
  const [shown, setShown] = useState("")
  useEffect(() => {
    const hints = [
      t("Discuss with Sky about what the locals are saying"),
      t("Discuss with Sky about where the locals are going"),
      t("Discuss with Sky about the hottest places right now"),
    ].map((hint) => Array.from(hint))
    if (stillness()) {
      setShown(`${hints[0].join("")}...`)
      return
    }
    let timer = 0
    let [at, length, dots] = [0, 0, 0]
    let erasing = false
    const step = () => {
      const hint = hints[at]
      let wait = TYPE_MS
      if (erasing) {
        const next = hints[(at + 1) % hints.length]
        const kept = hint.findIndex((letter, i) => letter !== next[i])
        if (dots) dots--
        else length--
        wait = ERASE_MS
        if (!dots && length <= kept) {
          erasing = false
          at = (at + 1) % hints.length
          wait = DOT_MS
        }
      } else if (length < hint.length) {
        length++
        if (length === hint.length) wait = DOT_MS
      } else {
        dots++
        wait = DOT_MS
        if (dots === 3) {
          erasing = true
          wait = READ_MS
        }
      }
      setShown(hint.slice(0, length).join("") + ".".repeat(dots))
      timer = window.setTimeout(step, wait)
    }
    timer = window.setTimeout(step, 260)
    return () => clearTimeout(timer)
  }, [])
  return (
    <span aria-hidden className="chat-hint pointer-events-none absolute inset-x-2 top-2 text-sm text-muted-foreground">
      {shown}
    </span>
  )
}
