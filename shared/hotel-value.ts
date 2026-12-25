/** How good a deal a hotel is. Under Stay and for Sky, so both put the same ones first. */

type Rated = { rating?: number; reviews?: number }

/** A few glowing reviews say less than thousands of good ones, so small counts pull towards the average. */
export const trusted = (h: Rated) => ((h.rating ?? 7.5) * (h.reviews ?? 0) + 8.2 * 400) / ((h.reviews ?? 0) + 400)

/** Scores a hotel among others with these prices a night: mostly how good guests found it, then a fair price for the area, then how close it is. */
export function valueAmong(nights: number[]) {
  const prices = nights.filter(Number.isFinite).sort((a, b) => a - b)
  const usual = prices[Math.floor(prices.length / 2)] ?? 1
  return (h: Rated & { night: number; km: number }) => trusted(h) - 0.45 * Math.max(-1.5, Math.min(2.5, Math.log2(h.night / usual))) - 0.4 * h.km
}
