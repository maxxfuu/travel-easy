import { createAuthClient } from "better-auth/react"
import { t } from "./i18n"

export const authClient = createAuthClient()

/** Why a sign-in request failed: Better Auth's own code, or one of these. */
export type AuthFailure = "OFFLINE" | "TOO_MANY" | "TOO_MANY_TRIES" | "SERVER" | (string & {})

type Answer = { error: { code?: string; status: number } | null }

/** Runs a Better Auth request; null means it worked. */
export async function failureOf(request: Promise<Answer>): Promise<AuthFailure | null> {
  try {
    const { error } = await request
    if (!error) return null
    if (error.status === 429) return error.code === "TOO_MANY_TRIES" ? error.code : "TOO_MANY"
    return error.status >= 500 ? "SERVER" : (error.code ?? "SERVER")
  } catch {
    return "OFFLINE"
  }
}

/** For failures that aren't about one field. */
export const failureText = (failure: AuthFailure) =>
  t(
    failure === "OFFLINE"
      ? "Couldn't connect. Check your internet and try again."
      : failure === "TOO_MANY"
        ? "Too many tries. Wait a minute, then try again."
        : failure === "TOO_MANY_TRIES"
          ? "Too many wrong passwords. Reset your password, or try again tomorrow."
        : "Something went wrong on our side. Try again.",
  )

export const MIN_PASSWORD = 8
export const MAX_PASSWORD = 128
