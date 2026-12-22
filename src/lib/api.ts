import type { ApiError, Config, CreateItinerary, ErrorCode, FullItinerary, ItineraryList, Me, UpdateMe, UpdateSettings } from "@shared/api"
import type { z } from "zod"
import { getLang, msg, t, tr, type Message } from "./i18n"

/** `status` is 0 when the server couldn't be reached. `message` can be shown to people. */
export class ApiRequestError extends Error {
  readonly status: number
  readonly code: ErrorCode
  constructor(status: number, code: ErrorCode, message: string) {
    super(message)
    this.name = "ApiRequestError"
    this.status = status
    this.code = code
  }
}

/** The server explains itself in English. In another language, its code says enough. */
const BY_CODE: Record<ErrorCode, Message> = {
  bad_request: "Something in it can't be saved.",
  unauthorized: "Log in to continue.",
  forbidden: "You can't do that here.",
  not_found: "It isn't there any more.",
  conflict: "It was changed somewhere else.",
  too_large: "That's too big to save.",
  limit_reached: "There's no room for more.",
  unavailable: "Travel Easy isn't answering. Try again in a minute.",
  internal: "Something went wrong on our side. Try again.",
}

/** What to tell someone about an error, in their language. */
export function errorText(error: unknown): string {
  const { message } = error as Error
  const text = tr(message)
  return error instanceof ApiRequestError && getLang() !== "en" && text === message ? t(BY_CODE[error.code] ?? BY_CODE.internal) : text
}

const TIMEOUT_MS = 30_000
const unreachable = () => new ApiRequestError(0, "unavailable", msg("Couldn't reach Travel Easy. Check your connection and try again."))

/** Calls an endpoint in docs/api.md. A Blob is sent as it is, anything else as JSON. */
export async function request<T = void>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  let text: string
  try {
    res = await fetch(`/api${path}`, {
      method,
      body: body === undefined || body instanceof Blob ? body : JSON.stringify(body),
      headers: body === undefined ? undefined : { "Content-Type": body instanceof Blob ? body.type : "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (res.status === 204) return undefined as T
    text = await res.text()
  } catch {
    throw unreachable()
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    // Not from our server but something in front of it, like a hotel's Wi-Fi login page: nothing was saved.
    if (res.status === 413) throw new ApiRequestError(413, "too_large", msg("That's too big to save."))
    if (res.status === 401) throw new ApiRequestError(401, "unauthorized", msg("Log in to continue."))
    if (res.status >= 429) throw new ApiRequestError(res.status, "unavailable", msg("Travel Easy isn't answering. Try again in a minute."))
    throw unreachable()
  }
  if (res.ok) return json as T
  const error = (json as Partial<ApiError> | null)?.error
  throw new ApiRequestError(res.status, error?.code ?? "internal", error?.message ?? msg("Something went wrong on our side. Try again."))
}

export const getConfig = () => request<Config>("GET", "/config")

export const getMe = () => request<Me>("GET", "/me")
export const updateMe = (patch: z.input<typeof UpdateMe>) => request<Me>("PATCH", "/me", patch)
export const updateSettings = (patch: z.input<typeof UpdateSettings>) => request<Me["settings"]>("PATCH", "/me/settings", patch)
/** Shrink the picture first: see LIMITS.avatarBytes and AVATAR_TYPES. */
export const uploadAvatar = (picture: Blob) => request<{ image: string }>("PUT", "/me/avatar", picture)
export const deleteAvatar = () => request("DELETE", "/me/avatar")

export const getItineraries = () => request<ItineraryList>("GET", "/itineraries")
export const getItinerary = (id: string) => request<FullItinerary>("GET", `/itineraries/${id}`)
export const createItinerary = (body: z.input<typeof CreateItinerary>) => request<FullItinerary>("POST", "/itineraries", body)
