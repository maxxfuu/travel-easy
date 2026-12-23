import { Hono } from "hono"
import { AskSky, type SkyEvent } from "../../shared/api.js"
import { ApiFailure, body, forLog, type Env } from "../http.js"
import { askSky } from "../sky.js"

/** Questions for Sky. The answer comes in parts, one JSON object per line: see SkyEvent. */
export const chat = new Hono<Env>()

chat.post("/", async (c) => {
  const left = new AbortController()
  const events = askSky(c.var.db, await body(c, AskSky), c.var.user.id, left.signal)
  const encoder = new TextEncoder()
  const line = (event: SkyEvent) => encoder.encode(`${JSON.stringify(event)}\n`)
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await events.next()
        if (done) controller.close()
        else controller.enqueue(line(value))
      } catch (e) {
        if (left.signal.aborted) return
        // Too late for an error status.
        if (!(e instanceof ApiFailure)) console.error("chat:", forLog(e))
        controller.enqueue(line({ type: "error", code: e instanceof ApiFailure ? "unavailable" : "internal", message: e instanceof ApiFailure ? e.message : "Something went wrong on our side. Try again." }))
        controller.close()
      }
    },
    // The person left or asked something else.
    async cancel() {
      left.abort()
      await events.return(undefined)
    },
  })
  return c.body(stream, 200, { "Content-Type": "application/x-ndjson; charset=utf-8", "X-Accel-Buffering": "no" })
})
