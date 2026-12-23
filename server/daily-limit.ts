import { ApiFailure } from "./http.js"

const DAY_MS = 86_400_000

/** So nobody spends what everyone shares. Counted for as long as this server runs. */
export function dailyLimit(perDay: number, message: string) {
  const used = new Map<string, { since: number; count: number }>()
  return (userId: string) => {
    const now = Date.now()
    for (const [id, { since }] of used) if (now - since >= DAY_MS) used.delete(id)
    const mine = used.get(userId) ?? { since: now, count: 0 }
    if (mine.count >= perDay) throw new ApiFailure("limit_reached", message)
    mine.count++
    used.set(userId, mine)
  }
}
