import { useState } from "react"
import { FileTextIcon, XIcon } from "lucide-react"
import { readFile, type SentFile } from "@/lib/chat-files"
import { t } from "@/lib/i18n"

/** An image or file to send along. Images have an address to show them from. */
export type ChatFile = { id: string; file: File; url?: string; /** Made ready in the background. */ ready: Promise<SentFile> }

export const toChatFile = (file: File): ChatFile => ({
  ready: readFile(file),
  id: crypto.randomUUID(),
  file,
  url: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
})

function size(bytes: number) {
  if (bytes < 1000) return `${bytes} B`
  if (bytes < 1_000_000) return `${Math.round(bytes / 1000)} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

/** What's been added, above the words. */
export function ChatFiles({ files, onRemove }: { files: ChatFile[]; onRemove: (file: ChatFile) => void }) {
  if (!files.length) return null
  return (
    <ul aria-label={t("Added files")} className="flex max-h-36 flex-wrap gap-2 overflow-y-auto p-1.5">
      {files.map((f) => (
        <Item key={f.id} item={f} onRemove={() => onRemove(f)} />
      ))}
    </ul>
  )
}

function Item({ item: { file, url }, onRemove }: { item: ChatFile; onRemove: () => void }) {
  // Not every browser can show every kind of image.
  const [broken, setBroken] = useState(false)
  return (
    <li className="relative h-14 transition-[opacity,scale] duration-150 ease-out starting:scale-95 starting:opacity-0 motion-reduce:transition-none">
      {url && !broken ? (
        <img src={url} alt={file.name} title={file.name} onError={() => setBroken(true)} className="size-14 rounded-xl border border-border object-cover" />
      ) : (
        <div title={file.name} className="flex h-14 w-48 items-center gap-2 rounded-xl border border-border bg-muted/50 pr-3 pl-2.5">
          <FileTextIcon className="size-5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 text-xs">
            <span className="block truncate font-medium">{file.name}</span>
            <span className="text-muted-foreground">{size(file.size)}</span>
          </span>
        </div>
      )}
      <button
        type="button"
        aria-label={t("Remove {name}", { name: file.name })}
        onClick={(e) => {
          e.stopPropagation()
          onRemove()
        }}
        className="absolute -top-1.5 -right-1.5 grid size-5 cursor-pointer place-items-center rounded-full bg-foreground text-background shadow-sm outline-none after:absolute after:-inset-1.5 focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <XIcon className="size-3" />
      </button>
    </li>
  )
}
