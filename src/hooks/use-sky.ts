import { useEffect, useRef, useState } from "react"
import { errorText } from "@/lib/api"
import type { SentFile } from "@/lib/chat-files"
import { msg, type Message } from "@/lib/i18n"
import { refreshAccess } from "@/lib/library"
import { askSky, locate, type FoundSpot } from "@/lib/sky"
import { deleteChat, lastChat, listChats, loadChat, newChat, restoreChat, saveChat, type Chat, type Turn } from "@/lib/sky-chat"
import { count } from "@/lib/metrics"
import { spotPicker } from "@/lib/spot-picker"
import type { Spot } from "@shared/api"
import type { Day, Place } from "@/lib/types"

const STEPS = {
  planning: msg("Looking at your trip…"),
  searching: msg("Searching what locals post…"),
  reading: msg("Reading what they say…"),
  locating: msg("Finding the places on the map…"),
}

const STOPPED = msg("Stopped before Sky was done.")

/** The chats with Sky about this itinerary. The map shows the spots of one answer at a time: the last, or one that's picked. */
export function useSky(itineraryId: string, places: Place[], days: Day[]) {
  const [chat, setChat] = useState(() => lastChat(itineraryId))
  const { turns } = chat
  const setTurns = (update: (turns: Turn[]) => Turn[]) => setChat((c) => ({ ...c, turns: update(c.turns) }))
  /** What Sky is doing for the last question, until it's done. */
  const [step, setStep] = useState<Message | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [pickedTurn, setPickedTurn] = useState<string | null>(null)
  /** What the map should show. Not simply the spots: adding one to the trip shouldn't move the map. */
  const [focus, setFocus] = useState<{ lat: number; lng: number }[] | null>(null)
  const running = useRef<AbortController | null>(null)
  useEffect(() => () => running.current?.abort(), [])
  useEffect(() => {
    if (!step) saveChat(itineraryId, chat)
  }, [itineraryId, chat, step])

  // A question like "which of those is cheapest?" has no spots of its own, so the ones it's about stay.
  const shown = turns.find((turn) => turn.id === pickedTurn) ?? turns.findLast((turn) => turn.spots.length > 0)
  const spots = (step && !pickedTurn ? turns.at(-1)! : shown)?.spots.filter((s) => !s.added) ?? []

  /** Changes to another chat. One that's still being answered is stopped, and keeps what it has. */
  const change = (next: Chat) => {
    running.current?.abort()
    if (step) saveChat(itineraryId, { ...chat, turns: turns.map((turn, i) => (i === turns.length - 1 ? { ...turn, error: STOPPED } : turn)) })
    setChat(next)
    setStep(null)
    setFocus(next.turns.findLast((turn) => turn.spots.length > 0)?.spots.filter((s) => !s.added) ?? null)
    setSelectedId(null)
    setPickedTurn(null)
  }

  const ask = async (question: string, files: SentFile[], fileNames: string[]) => {
    running.current?.abort()
    const ctrl = new AbortController()
    running.current = ctrl
    const { signal } = ctrl
    const id = crypto.randomUUID()
    /** Does nothing once another chat was opened. */
    const update = (change: (turn: Turn) => Partial<Turn>) => {
      if (!signal.aborted) setTurns((all) => all.map((turn) => (turn.id === id ? { ...turn, ...change(turn) } : turn)))
    }
    const earlier = turns
    setSelectedId(null)
    setPickedTurn(null)
    setFocus(null)
    setStep(STEPS.planning)
    const turn: Turn = { id, question, files: fileNames, saw: "", sample: false, answer: "", spots: [], missing: [], planned: 0, error: "" }
    setChat((c) => ({ ...c, at: Date.now(), turns: [...c.turns, turn] }))
    const found: FoundSpot[] = []
    let area: Parameters<typeof locate>[1] | undefined
    const picker = spotPicker<Spot>(async (spot) => {
      const at = await locate(spot, area!, places, signal)
      if (at === "planned") update((turn) => ({ planned: turn.planned + 1 }))
      else if (at === "missing") update((turn) => ({ missing: [...turn.missing, spot.name] }))
      else {
        found.push(at)
        update((turn) => ({ spots: [...turn.spots, at] }))
        return true
      }
      return false
    })
    try {
      for await (const event of askSky(question, files, earlier, places, days, signal)) {
        if (signal.aborted) return
        if (event.type === "start") update(() => ({ sample: event.sample }))
        if (event.type === "step") setStep(STEPS[event.step])
        if (event.type === "files") update(() => ({ saw: event.text }))
        if (event.type === "answer") update((turn) => ({ answer: turn.answer + event.text }))
        if (event.type === "spots") {
          // They come one by one. Looking them up doesn't wait for the rest.
          if (!area) setFocus([event.area])
          area = event.area
          event.spots.forEach(picker.add)
        }
      }
      if (signal.aborted) return
      if (area) setStep(STEPS.locating)
      await picker.finish()
      if (signal.aborted) return
      if (area) count("Sky showed places", { shown: found.length })
      if (found.length > 0) setFocus(found)
      // The one place they asked for: its card is what they'd open next.
      if (found.length === 1 && !found[0].source) setSelectedId(found[0].id)
      setStep(null)
    } catch (e) {
      if (signal.aborted) return
      update(() => ({ error: errorText(e) }))
      setStep(null)
    } finally {
      void refreshAccess()
    }
  }

  return {
    turns,
    step,
    ask,
    chatId: chat.id,
    startOver: () => change(newChat()),
    pastChats: () => listChats(itineraryId),
    openChat: (id: string) => {
      const next = id !== chat.id && loadChat(itineraryId, id)
      if (next) change(next)
    },
    /** Gives back a way to undo it. */
    deleteChat: (id: string) => {
      const gone = loadChat(itineraryId, id)
      if (id === chat.id) change(newChat())
      deleteChat(itineraryId, id)
      return () => gone && restoreChat(itineraryId, gone)
    },
    focus,
    spots,
    selected: spots.find((s) => s.id === selectedId) ?? null,
    select: (id: string | null) => {
      setSelectedId(id)
      const turn = id && turns.find((turn) => turn.spots.some((s) => s.id === id))
      if (turn) setPickedTurn(turn.id)
    },
    /** Takes a spot off the map, once it's in the trip. */
    markAdded: (id: string) => {
      count("Sky's place added")
      setTurns((all) => all.map((turn) => ({ ...turn, spots: turn.spots.map((s) => (s.id === id ? { ...s, added: true } : s)) })))
    },
  }
}

export type SkyState = ReturnType<typeof useSky>
