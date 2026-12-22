import { useEffect, useRef, useState } from "react"
import { UserIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ApiRequestError, deleteAvatar, errorText, updateMe, uploadAvatar } from "@/lib/api"
import { authClient, failureOf, failureText } from "@/lib/auth-client"
import { avatarImage } from "@/lib/avatar-image"
import { t, tr } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { User } from "@shared/api"

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words
  // Spread, so an emoji or a rare character isn't cut in half.
  return ends.map((w) => [...w][0].toUpperCase()).join("")
}

/** Their picture, or their initials when there's none or it doesn't load. */
export function UserAvatar({ user, image = user?.image, className }: { user: User | null; image?: string | null; className?: string }) {
  return (
    <Avatar aria-hidden className={className}>
      {/* Google refuses its photos to pages that say where they are. */}
      {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" draggable={false} />}
      <AvatarFallback className="bg-neutral-600 text-[length:inherit] text-white">{(user && initials(user.name)) || <UserIcon className="size-1/2" />}</AvatarFallback>
    </Avatar>
  )
}

const reason = (e: unknown) => (e instanceof ApiRequestError ? errorText(e) : failureText("OFFLINE"))

export function ProfileDialog({
  open,
  onOpenChange,
  user,
  onChange,
  onDelete,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: User
  onChange: (changes: Partial<User>) => void
  onDelete: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <Profile user={user} onChange={onChange} onClose={() => onOpenChange(false)} onDelete={onDelete} />
      </DialogContent>
    </Dialog>
  )
}

function Profile({ user, onChange, onClose, onDelete }: { user: User; onChange: (changes: Partial<User>) => void; onClose: () => void; onDelete: () => void }) {
  const [name, setName] = useState(user.name)
  const [nameError, setNameError] = useState<string>()
  const [saving, setSaving] = useState(false)
  /** The new photo while it's on its way up. */
  const [preview, setPreview] = useState<string | null>(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoError, setPhotoError] = useState<string>()
  const file = useRef<HTMLInputElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview])

  const changePhoto = async (chosen: File) => {
    setPhotoError(undefined)
    setPhotoBusy(true)
    try {
      const blob = await avatarImage(chosen).catch((e: Error) => {
        setPhotoError(tr(e.message))
        return null
      })
      if (!blob) return
      setPreview(URL.createObjectURL(blob))
      onChange({ image: (await uploadAvatar(blob)).image })
    } catch (e) {
      setPhotoError(reason(e))
      setPreview(null)
    } finally {
      setPhotoBusy(false)
    }
  }

  const removePhoto = async () => {
    setPhotoError(undefined)
    setPhotoBusy(true)
    try {
      await deleteAvatar()
      setPreview(null)
      onChange({ image: null })
    } catch (e) {
      setPhotoError(reason(e))
    } finally {
      setPhotoBusy(false)
    }
  }

  const save = async () => {
    const trimmed = name.trim()
    if (saving) return
    if (trimmed === user.name) return onClose()
    if (!trimmed) {
      setNameError(t("Enter your name."))
      nameField.current?.focus()
      return
    }
    setSaving(true)
    try {
      onChange({ name: (await updateMe({ name: trimmed })).user.name })
      onClose()
    } catch (e) {
      setNameError(reason(e))
      setSaving(false)
    }
  }

  return (
    <form
      noValidate
      className="grid min-w-0 gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <DialogHeader>
        <DialogTitle>{t("Profile")}</DialogTitle>
      </DialogHeader>
      <div className="flex items-center gap-4">
        <UserAvatar user={user} image={preview ?? user.image} className={cn("size-20 text-2xl transition-opacity duration-150 ease-out", photoBusy && "opacity-60")} />
        <div className="flex min-w-0 flex-col items-start gap-1.5">
          <Button type="button" variant="outline" disabled={photoBusy} focusableWhenDisabled className="data-disabled:opacity-50 pointer-coarse:h-10" onClick={() => file.current?.click()}>
            {t("Change photo")}
          </Button>
          {user.image && (
            <Button type="button" variant="ghost" disabled={photoBusy} focusableWhenDisabled className="text-muted-foreground data-disabled:opacity-50 pointer-coarse:h-10" onClick={() => void removePhoto()}>
              {t("Remove photo")}
            </Button>
          )}
        </div>
        <input
          ref={file}
          type="file"
          accept="image/*"
          aria-label={t("Photo")}
          className="hidden"
          onChange={(e) => {
            const chosen = e.target.files?.[0]
            e.target.value = "" // so the same file can be chosen again
            if (chosen) void changePhoto(chosen)
          }}
        />
      </div>
      <FieldError>{photoError}</FieldError>
      <Field data-invalid={!!nameError}>
        <FieldLabel htmlFor="profile-name">{t("Your name")}</FieldLabel>
        <Input
          ref={nameField}
          id="profile-name"
          autoComplete="name"
          maxLength={100}
          value={name}
          aria-invalid={!!nameError}
          aria-describedby={nameError ? "profile-name-error" : undefined}
          className="pointer-coarse:h-10"
          onChange={(e) => {
            setName(e.target.value)
            setNameError(undefined)
          }}
        />
        <FieldError id="profile-name-error">{nameError}</FieldError>
      </Field>
      <Field>
        <FieldLabel htmlFor="profile-email">{t("Email")}</FieldLabel>
        <Input id="profile-email" type="email" readOnly value={user.email} className="bg-muted/50 text-muted-foreground pointer-coarse:h-10" />
      </Field>
      <DialogFooter>
        <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive sm:mr-auto pointer-coarse:h-10" onClick={onDelete}>
          {t("Delete account")}
        </Button>
        <Button type="button" variant="outline" className="pointer-coarse:h-10" onClick={onClose}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={saving} focusableWhenDisabled className="data-disabled:opacity-50 pointer-coarse:h-10">
          {t(saving ? "Saving…" : "Save")}
        </Button>
      </DialogFooter>
    </form>
  )
}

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
