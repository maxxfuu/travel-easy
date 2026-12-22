import { useId } from "react"
import { AppleLogo, GoogleLogo } from "@/components/logos"
import { Button } from "@/components/ui/button"
import { Field, FieldDescription, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const TEXT = {
  login: {
    title: "Welcome back",
    intro: "Log in to pick up your trip.",
    question: "Don't have an account?",
    other: "Sign up",
    href: "#signup",
  },
  signup: {
    title: "Create your account",
    intro: "Your whole trip on one map.",
    question: "Already have an account?",
    other: "Log in",
    href: "#login",
  },
}

/** Built on shadcn's login-02. `onContinue` runs whichever way someone continues; what they type goes nowhere. */
export function LoginForm({
  mode,
  onContinue,
  className,
  ...props
}: Omit<React.ComponentProps<"form">, "onSubmit"> & { mode: "login" | "signup"; onContinue: () => void }) {
  const id = useId()
  const text = TEXT[mode]
  return (
    <form
      noValidate
      aria-labelledby={`${id}-title`}
      className={cn("flex flex-col gap-6", className)}
      onSubmit={(e) => {
        e.preventDefault()
        onContinue()
      }}
      {...props}
    >
      <FieldGroup>
        <div className="flex flex-col items-center gap-1 text-center">
          <h1 id={`${id}-title`} tabIndex={-1} className="text-2xl font-bold tracking-tight outline-none">
            {text.title}
          </h1>
          <p className="text-sm text-balance text-muted-foreground">{text.intro}</p>
        </div>
        {mode === "signup" && (
          <Field>
            <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
            <Input id={`${id}-name`} autoComplete="name" className="h-10" />
          </Field>
        )}
        <Field>
          <FieldLabel htmlFor={`${id}-email`}>Email</FieldLabel>
          <Input id={`${id}-email`} type="email" autoComplete="email" placeholder="you@example.com" className="h-10" />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-password`}>Password</FieldLabel>
          <Input id={`${id}-password`} type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} className="h-10" />
        </Field>
        <Field>
          <Button type="submit" className="h-10">
            Continue
          </Button>
        </Field>
        <FieldSeparator className="*:data-[slot=field-separator-content]:bg-background">or</FieldSeparator>
        <Field>
          <Button variant="outline" type="button" className="h-10" onClick={onContinue}>
            <GoogleLogo />
            Continue with Google
          </Button>
          <Button variant="outline" type="button" className="h-10" onClick={onContinue}>
            <AppleLogo className="-mt-0.5" />
            Continue with Apple
          </Button>
        </Field>
        <FieldDescription className="text-center">
          {text.question}{" "}
          <a href={text.href} className="font-medium text-foreground">
            {text.other}
          </a>
        </FieldDescription>
      </FieldGroup>
    </form>
  )
}
