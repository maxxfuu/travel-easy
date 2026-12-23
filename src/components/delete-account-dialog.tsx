import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { authClient, failureOf, failureText } from "@/lib/auth-client"
import { t } from "@/lib/i18n"

export function DeleteAccountDialog({ open, onOpenChange, onDeleted }: { open: boolean; onOpenChange: (open: boolean) => void; onDeleted: () => void }) {
  // Not closed halfway through, when it may be too late to change their mind.
  const [busy, setBusy] = useState(false)
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <DeleteAccount busy={busy} setBusy={setBusy} onClose={() => onOpenChange(false)} onDeleted={onDeleted} />
      </DialogContent>
    </Dialog>
  )
}

function DeleteAccount({ busy, setBusy, onClose, onDeleted }: { busy: boolean; setBusy: (busy: boolean) => void; onClose: () => void; onDeleted: () => void }) {
  /** Null until it's known. People who only use Google or Apple have none. */
  const [hasPassword, setHasPassword] = useState<boolean | null>(null)
  const [password, setPassword] = useState("")
  const [passwordError, setPasswordError] = useState<string>()
  const [error, setError] = useState<string>()
  const field = useRef<HTMLInputElement>(null)

  useEffect(() => {
    authClient.listAccounts().then(
      ({ data }) => (data ? setHasPassword(data.some((a) => a.providerId === "credential")) : setError(failureText("SERVER"))),
      () => setError(failureText("OFFLINE")),
    )
  }, [])

  const wrong = (message: string) => {
    setPasswordError(message)
    field.current?.focus()
  }

  const remove = async () => {
    if (busy || hasPassword === null) return
    if (hasPassword && !password) return wrong(t("Enter your password."))
    setError(undefined)
    setBusy(true)
    const failure = await failureOf(authClient.deleteUser(hasPassword ? { password } : {}))
    setBusy(false)
    if (!failure) onDeleted()
    else if (failure === "INVALID_PASSWORD") wrong(t("That password isn't right."))
    else if (failure === "SESSION_EXPIRED" || failure === "SESSION_NOT_FRESH") setError(t("To be sure it's you, log out, log in again, then delete your account."))
    else setError(failureText(failure))
  }

  return (
    <form
      noValidate
      className="grid min-w-0 gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void remove()
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("Delete your account?")}</DialogTitle>
        <DialogDescription>{t("This deletes your profile, your photo and all your itineraries for good. You can't get them back.")}</DialogDescription>
      </DialogHeader>
      {hasPassword && (
        <Field data-invalid={!!passwordError}>
          <FieldLabel htmlFor="delete-password">{t("Password")}</FieldLabel>
          <Input
            ref={field}
            id="delete-password"
            type="password"
            autoComplete="current-password"
            value={password}
            aria-invalid={!!passwordError}
            aria-describedby={passwordError ? "delete-password-error" : undefined}
            className="pointer-coarse:h-10"
            onChange={(e) => {
              setPassword(e.target.value)
              setPasswordError(undefined)
            }}
          />
          <FieldError id="delete-password-error">{passwordError}</FieldError>
        </Field>
      )}
      <FieldError>{error}</FieldError>
      <DialogFooter>
        <Button type="button" variant="outline" disabled={busy} className="pointer-coarse:h-10" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" variant="destructive" disabled={busy || hasPassword === null} focusableWhenDisabled className="data-disabled:opacity-50 pointer-coarse:h-10">
          {t(busy ? "Deleting…" : "Delete account")}
        </Button>
      </DialogFooter>
    </form>
  )
}
