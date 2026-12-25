/**
 * Does a big task in pieces, a few at a time: the next one starts as soon as another is done. What they give comes out in
 * the order of the pieces, and the first one's right away. When one fails, the others still finish before it's thrown.
 */
export async function* inTurn<T>(pieces: ((signal: AbortSignal) => AsyncIterable<T>)[], atOnce: number, signal: AbortSignal): AsyncGenerator<T> {
  const stop = new AbortController()
  const either = AbortSignal.any([signal, stop.signal])
  const lines = pieces.map(() => ({ ready: [] as T[], done: false }))
  const failed: unknown[] = []
  let next = 0
  let wake = () => {}
  const work = async () => {
    while (next < pieces.length && !either.aborted) {
      const i = next++
      const line = lines[i]!
      try {
        for await (const part of pieces[i]!(either)) {
          line.ready.push(part)
          wake()
        }
      } catch (e) {
        failed.push(e)
      }
      line.done = true
      wake()
    }
  }
  const working = Promise.all(Array.from({ length: atOnce }, work)).then(() => {
    // Those that never started, as it was stopped.
    for (const line of lines) line.done = true
    wake()
  })
  try {
    for (const line of lines) {
      for (;;) {
        while (line.ready.length > 0) yield line.ready.shift()!
        if (line.done) break
        await new Promise<void>((resolve) => (wake = resolve))
      }
    }
    await working
    if (failed.length > 0) throw failed[0]
    signal.throwIfAborted()
  } finally {
    // Nobody reads the rest, and it costs money.
    stop.abort()
  }
}
