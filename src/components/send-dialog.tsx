import { useRef, useState } from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { UserAvatar } from "@/components/user-avatar"
import type { Person } from "@shared/api"
import { errorText, findPerson } from "@/lib/api"
import { t } from "@/lib/i18n"
import { getCode, inviteTo } from "@/lib/library"

/** Wait until they pause, so "ana@example.co" isn't looked up on the way to ".com". */
const PAUSE_MS = 300

/** Find someone by their email address and invite them to the open itinerary. The parent remounts it (via key) each time it opens. */
export function SendDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  /** Undefined until a whole address is there, null when it's nobody's. */
  const [person, setPerson] = useState<Person | null>()
  /** An answer about an address that was changed meanwhile is ignored. */
  const latest = useRef("")

  const search = async (typed: string) => {
    const email = typed.trim()
    latest.current = email
    setPerson(undefined)
    if (!/^\S+@\S+\.\S{2,}$/.test(email)) return
    await new Promise((done) => setTimeout(done, PAUSE_MS))
    if (latest.current !== email) return
    try {
      const found = await findPerson(email)
      if (latest.current === email) setPerson(found.person)
    } catch (e) {
      if (latest.current === email) toast.error(t("Search failed"), { description: errorText(e) })
    }
  }

  const send = async () => {
    if (!person) return
    onOpenChange(false)
    try {
      await inviteTo(latest.current)
      toast.success(t("Invitation sent"))
    } catch (e) {
      toast.error(t("Couldn't send the invitation"), { description: errorText(e) })
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form
          noValidate
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("Send itinerary")}</DialogTitle>
          </DialogHeader>
          <Input autoFocus type="email" autoComplete="off" maxLength={254} aria-label={t("Search by email")} placeholder={t("Search by email")} onChange={(e) => void search(e.target.value)} />
          <div role="status" className="flex h-9 min-w-0 items-center gap-3 text-sm">
            {person && (
              <>
                <UserAvatar user={person} className="size-9 text-xs" />
                <p className="min-w-0 flex-1 truncate font-medium">{person.name}</p>
                <Button type="submit">{t("Send")}</Button>
              </>
            )}
            {person === null && <p className="text-muted-foreground">{t("No one found")}</p>}
          </div>
        </form>
        <Code />
      </DialogContent>
    </Dialog>
  )
}

/** A code to share instead, for anyone who gets it. Made only when asked for, so that few of them exist. */
function Code() {
  const [code, setCode] = useState<string>()
  const [state, setState] = useState<"making" | "copied">()

  const make = async () => {
    if (state) return
    setState("making")
    try {
      setCode(await getCode())
    } catch (e) {
      toast.error(t("Couldn't make a code"), { description: errorText(e) })
    }
    setState(undefined)
  }
  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setState("copied")
      setTimeout(() => setState(undefined), 1500)
    } catch {
      // Not allowed here. It can still be read.
    }
  }

  return (
    <div className="flex h-9 items-center justify-between gap-3 border-t pt-4 box-content">
      <p className="text-sm font-medium">{t("Invite code")}</p>
      {code ? (
        <div role="status" className="flex items-center gap-1.5">
          <span title={t("Works for 24 hours")} className="font-mono text-lg font-semibold tracking-[0.2em] select-all">{code}</span>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={t(state === "copied" ? "Copied" : "Copy code")} title={t(state === "copied" ? "Copied" : "Copy code")} onClick={() => void copy(code)}>
            {state === "copied" ? <CheckIcon /> : <CopyIcon />}
          </Button>
        </div>
      ) : (
        <Button type="button" variant="outline" aria-disabled={state === "making"} onClick={() => void make()}>
          {t("Create code")}
        </Button>
      )}
    </div>
  )
}
