/** How many spots an answer shows, and how many of them may come from the same site while others have some too. */
export const MOST_SPOTS = 5
const MOST_EACH = 2

/**
 * Chooses which of the suggested spots to show. They come one by one, best first, and more than are needed, as some
 * can't be found on the map or are already in the trip. Only as many are looked up as there's still room for. Those
 * without a source were asked for by name, so they're all shown, and take no room from the others.
 */
export function spotPicker<T extends { source: { platform: string } | null }>(show: (spot: T) => Promise<boolean>) {
  const waiting: T[] = []
  /** Shown, or being looked up. */
  const taken: T[] = []
  const looking = new Set<Promise<void>>()
  let all = false
  let problem: { error: unknown } | null = null

  const fromSame = (spot: T) => taken.filter((other) => other.source?.platform === spot.source?.platform).length
  const look = (spot: T, lost: () => void) => {
    const looked = show(spot)
      .then(
        (shown) => void (shown || lost()),
        (error: unknown) => void (problem ??= { error }),
      )
      .then(() => {
        looking.delete(looked)
        next()
      })
    looking.add(looked)
  }
  const next = () => {
    while (!problem && waiting.length > 0 && taken.length < MOST_SPOTS) {
      let i = waiting.findIndex((spot) => fromSame(spot) < MOST_EACH)
      // Another site may still be coming. If not, the best of what's left is fine.
      if (i < 0 && !all) return
      i = Math.max(i, 0)
      const [spot] = waiting.splice(i, 1)
      taken.push(spot)
      look(spot, () => taken.splice(taken.indexOf(spot), 1))
    }
  }
  return {
    add(spot: T) {
      if (!spot.source) return look(spot, () => {})
      waiting.push(spot)
      next()
    },
    /** Once every suggestion is in. Resolves when what's shown is final. */
    async finish() {
      all = true
      next()
      while (looking.size > 0) await Promise.all(looking)
      if (problem) throw (problem as { error: unknown }).error
    },
  }
}
