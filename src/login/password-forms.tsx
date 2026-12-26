import { useId, useState } from "react"
import { checkEmail, checkNewPassword, FormTitle, SubmitButton, TextField, useSubmit } from "@/components/login-form"
import { Field, FieldDescription, FieldError, FieldGroup } from "@/components/ui/field"
import { authClient, failureOf, failureText, MAX_PASSWORD } from "@/lib/auth-client"
import { t } from "@/lib/i18n"

const BackToLogin = () => (
  <FieldDescription className="text-center">
    <a href="#login" className="font-medium text-foreground">
      {t("Back To Log In")}
    </a>
  </FieldDescription>
)

/** Asks for a link to choose a new password. */
export function ForgotForm({ email, onEmailChange }: { email: string; onEmailChange: (email: string) => void }) {
  const id = useId()
  const [sent, setSent] = useState(false)
  const { form, busy, errors, run, clear } = useSubmit()
  return (
    <form
      ref={form}
      noValidate
      aria-labelledby={`${id}-title`}
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault()
        setSent(false)
        void run({ email: checkEmail(email) }, async () => {
          const failure = await failureOf(authClient.requestPasswordReset({ email: email.trim(), redirectTo: "/login" }))
          if (failure === "INVALID_EMAIL") return { email: t("This doesn't look like an email address.") }
          if (failure) return { form: failureText(failure) }
          setSent(true)
          return null
        })
      }}
    >
      <FieldGroup>
        <FormTitle id={`${id}-title`} title={t("Forgot your password?")} intro={t("We'll email you a link to choose a new one.")} />
        <TextField
          label={t("Email")}
          name="email"
          type="email"
          autoComplete="username"
          placeholder="you@example.com"
          value={email}
          error={errors.email}
          onChange={(e) => {
            onEmailChange(e.target.value)
            setSent(false)
            clear("email")
          }}
        />
        <Field>
          <SubmitButton busy={busy}>{t("Send Link")}</SubmitButton>
          <FieldError className="text-center">{errors.form}</FieldError>
          {/* Always the same, so nobody can find out who has an account. */}
          {sent && (
            <p role="status" className="text-center text-sm text-balance text-muted-foreground">
              {t("If that email has an account, a link is on its way. Check your spam folder too.")}
            </p>
          )}
        </Field>
        <BackToLogin />
      </FieldGroup>
    </form>
  )
}

/** Where the emailed link leads. */
export function ResetForm({ token, onDone }: { token: string; onDone: () => void }) {
  const id = useId()
  const [password, setPassword] = useState("")
  const { form, busy, errors, run, clear } = useSubmit()
  return (
    <form
      ref={form}
      noValidate
      aria-labelledby={`${id}-title`}
      aria-busy={busy}
      onSubmit={(e) => {
        e.preventDefault()
        void run({ password: checkNewPassword(password) }, async () => {
          const failure = await failureOf(authClient.resetPassword({ newPassword: password, token }))
          if (failure === "INVALID_TOKEN")
            return {
              form: (
                <>
                  {t("This link has expired or was already used.")}{" "}
                  <a href="#forgot" className="underline underline-offset-4">
                    {t("Get A New One")}
                  </a>
                </>
              ),
            }
          if (failure === "PASSWORD_TOO_SHORT" || failure === "PASSWORD_TOO_LONG")
            return { password: checkNewPassword(failure === "PASSWORD_TOO_SHORT" ? "" : "x".repeat(MAX_PASSWORD + 1)) }
          if (failure) return { form: failureText(failure) }
          onDone()
          return null
        })
      }}
    >
      <FieldGroup>
        <FormTitle id={`${id}-title`} title={t("Choose A New Password")} intro={t("Then log in with it.")} />
        <TextField
          label={t("New Password")}
          name="new-password"
          type="password"
          autoComplete="new-password"
          value={password}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value)
            clear("password")
          }}
        />
        <Field>
          <SubmitButton busy={busy}>{t("Save Password")}</SubmitButton>
          <FieldError className="text-center">{errors.form}</FieldError>
        </Field>
        <BackToLogin />
      </FieldGroup>
    </form>
  )
}
