import { useRef, useState } from "react"
import { HistoryIcon, Trash2Icon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { PromptInputAction } from "@/components/ui/prompt-input"
import type { SkyState } from "@/hooks/use-sky"
import { dateLocale, t } from "@/lib/i18n"
import type { Chat } from "@/lib/sky-chat"
import { cn } from "@/lib/utils"

/** The time for today's, the date for older ones. */
const when = (at: number) => {
  const date = new Date(at)
  const now = new Date()
  if (date.toDateString() === now.toDateString()) return date.toLocaleTimeString(dateLocale(), { hour: "numeric", minute: "2-digit" })
  return date.toLocaleDateString(dateLocale(), { month: "short", day: "numeric", year: date.getFullYear() === now.getFullYear() ? undefined : "numeric" })
}

/** Past chats about this itinerary, to go on with or delete. */
export function ChatHistory({ sky, onOpenChange, onPick }: { sky: SkyState; onOpenChange: (open: boolean) => void; /** Goes back to writing. */ onPick: () => void }) {
  const [open, setOpen] = useState(false)
  const picked = useRef(false)
  const change = (next: boolean) => {
    if (next) picked.current = false
    setOpen(next)
    onOpenChange(next)
  }
  return (
    <Popover open={open} onOpenChange={change}>
      <PromptInputAction tooltip={t("Past chats")}>
        <PopoverTrigger render={<Button variant="outline" size="icon" className="chat-past rounded-full pointer-coarse:size-10" aria-label={t("Past chats")} />}>
          <HistoryIcon />
        </PopoverTrigger>
      </PromptInputAction>
      {/* A press in here isn't one on the box, which would start writing. */}
      <PopoverContent side="top" sideOffset={8} className="max-h-[min(22rem,var(--available-height))] w-80 p-1" aria-label={t("Past chats")} finalFocus={() => !picked.current} onClick={(e) => e.stopPropagation()}>
        <ChatList
          sky={sky}
          onPick={(id) => {
            picked.current = true
            sky.openChat(id)
            change(false)
            onPick()
          }}
        />
      </PopoverContent>
    </Popover>
  )
}

function ChatList({ sky, onPick }: { sky: SkyState; onPick: (id: string) => void }) {
  const [chats, setChats] = useState(sky.pastChats)
  const remove = (chat: Chat) => {
    const undo = sky.deleteChat(chat.id)
    setChats(sky.pastChats())
    toast.success(t("Chat deleted"), { id: "chat-deleted", action: { label: t("Undo"), onClick: undo } })
  }
  if (chats.length === 0) return <p className="px-2 py-3 text-center text-xs text-muted-foreground">{t("No past chats yet")}</p>
  return (
    <ul>
      {chats.map((chat) => {
        const current = chat.id === sky.chatId
        const title = chat.turns[0].question
        return (
          <li key={chat.id} className={cn("flex items-center rounded-lg transition-colors duration-150 hover:bg-muted", current && "bg-muted")}>
            <button
              type="button"
              aria-current={current || undefined}
              onClick={() => onPick(chat.id)}
              className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset pointer-coarse:py-2.5"
            >
              <span className={cn("block truncate text-sm", current && "font-medium")}>{title}</span>
              <span className="block text-xs text-muted-foreground">{when(chat.at)}</span>
            </button>
            <Button variant="ghost" size="icon-sm" className="mr-1 text-muted-foreground hover:text-destructive pointer-coarse:size-10" aria-label={t("Delete chat “{name}”", { name: title })} onClick={() => remove(chat)}>
              <Trash2Icon />
            </Button>
          </li>
        )
      })}
    </ul>
  )
}
