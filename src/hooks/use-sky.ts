import { useEffect, useRef, useState } from "react"
import { errorText } from "@/lib/api"
import type { SentFile } from "@/lib/chat-files"
import { msg, type Message } from "@/lib/i18n"
import { askSky, locate, type FoundSpot } from "@/lib/sky"
import { loadChat, saveChat, type Turn } from "@/lib/sky-chat"
import type { Day, Place } from "@/lib/types"

const STEPS = {
  planning: msg("Looking at your trip…"),
  searching: msg("Searching what locals post…"),
  reading: msg("Reading what they say…"),
  locating: msg("Finding the places on the map…"),
}

/** The conversation with Sky about this itinerary. The map shows the spots of one answer at a time: the last, or one that's picked. */
export function useSky(itineraryId: string, places: Place[], days: Day[]) {
  const [turns, setTurns] = useState<Turn[]>(() => loadChat(itineraryId))
  /** What Sky is doing for the last question, until it's done. */
  const [step, setStep] = useState<Message | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pickedTurn, setPickedTurn] = useState<string | null>(null)
  /** What the map should show. Not simply the spots: adding one to the trip shouldn't move the map. */
  const [focus, setFocus] = useState<{ lat: number; lng: number }[] | null>(null)
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => {
    if (!step) saveChat(itineraryId, turns)
  }, [itineraryId, turns, step])

  // A question like "which of those is cheapest?" has no spots of its own, so the ones it's about stay.
  const shown = turns.find((turn) => turn.id === pickedTurn) ?? turns.findLast((turn) => turn.spots.length > 0)
  const spots = (step && !pickedTurn ? turns.at(-1)! : shown)?.spots.filter((s) => !s.added) ?? []

  const startOver = () => {
    running.current?.abort()
    setTurns([])
    setStep(null)
    setFocus(null)
    setSelectedId(null)
    setPickedTurn(null)
  }

  const ask = async (question: string, files: SentFile[], fileNames: string[]) => {
    running.current?.abort()
    const ctrl = new AbortController()
    running.current = ctrl
    const { signal } = ctrl
    const id = crypto.randomUUID()
    /** Does nothing once the conversation was started over. */
    const update = (change: (turn: Turn) => Partial<Turn>) => {
      if (!signal.aborted) setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)))
    }
    const earlier = turns
    setSelectedId(null)
    setPickedTurn(null)
    setFocus(null)
    setStep(STEPS.planning)
    setTurns([...turns, { id, question, files: fileNames, saw: "", sample: false, answer: "", spots: [], missing: [], planned: 0, error: "" }])
    const found: FoundSpot[] = []
    const lookups: Promise<unknown>[] = []
    try {
      for await (const event of askSky(question, files, earlier, places, days, signal)) {
        if (signal.aborted) return
        if (event.type === "start") update(() => ({ sample: event.sample }))
        if (event.type === "step") setStep(STEPS[event.step])
        if (event.type === "files") update(() => ({ saw: event.text }))
        if (event.type === "answer") update((turn) => ({ answer: turn.answer + event.text }))
        if (event.type === "spots") {
          const { area, spots } = event
          // They come one by one. Looking them up doesn't wait for the rest.
          if (lookups.length === 0) setFocus([area])
          lookups.push(
            ...spots.map(async (spot) => {
              const at = await locate(spot, area, places, signal)
              if (at === "planned") return update((turn) => ({ planned: turn.planned + 1 }))
              if (at === "missing") return update((turn) => ({ missing: [...turn.missing, spot.name] }))
              found.push(at)
              update((turn) => ({ spots: [...turn.spots, at] }))
            }),
          )
        }
      }
      if (signal.aborted) return
      if (lookups.length > 0) setStep(STEPS.locating)
      await Promise.all(lookups)
      if (signal.aborted) return
      if (found.length > 0) setFocus(found)
      setStep(null)
    } catch (e) {
      // Those still being looked up may fail too, with nobody waiting for them.
      void Promise.allSettled(lookups)
      if (signal.aborted) return
      update(() => ({ error: errorText(e) }))
      setStep(null)
    }
  }

  return {
    turns,
    step,
    ask,
    startOver,
    focus,
    spots,
    selected: spots.find((s) => s.id === selectedId) ?? null,
    select: (id: string | null) => {
      setSelectedId(id)
      const turn = id && turns.find((turn) => turn.spots.some((s) => s.id === id))
      if (turn) setPickedTurn(turn.id)
    },
    /** Takes a spot off the map, once it's in the trip. */
    markAdded: (id: string) => setTurns((all) => all.map((turn) => ({ ...turn, spots: turn.spots.map((s) => (s.id === id ? { ...s, added: true } : s)) }))),
  }
}

export type SkyState = ReturnType<typeof useSky>
