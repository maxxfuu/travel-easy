import type { RealtimeChannel, RealtimeClient } from "@supabase/realtime-js"
import { getLive } from "./api"

/** When the server couldn't say where to listen. */
const AGAIN_MS = 60_000
/** Not everyone gets the next hour's name in the same second. */
const SPREAD_MS = 60_000

type Heard = {
  /** Something in the itinerary changed. It doesn't say what: that's loaded from our own API. */
  changed: () => void
  /** Whether it's listening now. While it isn't, a change could go unheard. */
  listening: (is: boolean) => void
}

/**
 * Hears at once that someone changed the itinerary, on Premium or in a Premium host's trip. The browser listens to Supabase directly, on a name
 * that only the server can make and that changes every hour. For everyone else it does nothing. Returns how to stop.
 */
export function listen(itineraryId: string, heard: Heard) {
  let stopped = false
  let timer = 0
  let client: RealtimeClient | undefined
  let channel: RealtimeChannel | undefined

  const leave = () => {
    heard.listening(false)
    if (client && channel) void client.removeChannel(channel).catch(() => {})
    client?.disconnect()
    client = channel = undefined
  }
  const start = async () => {
    clearTimeout(timer)
    const answer = await getLive(itineraryId).catch(() => undefined)
    if (stopped) return
    leave()
    // Not for them, or not set up here: asking for the version does it.
    if (answer?.live === null) return
    if (!answer) return void (timer = window.setTimeout(start, AGAIN_MS))
    const { url, key, topic, until } = answer.live
    try {
      // Only those who use it load it.
      const { RealtimeClient } = await import("@supabase/realtime-js")
      if (stopped) return
      client = new RealtimeClient(url, { params: { apikey: key } })
      channel = client.channel(topic).on("broadcast", { event: "changed" }, () => heard.changed())
      // It joins again by itself when the connection was lost, and says so here.
      channel.subscribe((status) => stopped || heard.listening(status === "SUBSCRIBED"))
    } catch {
      leave()
    }
    timer = window.setTimeout(start, Math.max(AGAIN_MS, Date.parse(until) - Date.now() + Math.random() * SPREAD_MS))
  }
  void start()
  return () => {
    stopped = true
    clearTimeout(timer)
    leave()
  }
}
