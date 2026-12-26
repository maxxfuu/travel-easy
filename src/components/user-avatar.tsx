import { UserIcon } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import type { User } from "@shared/api"

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean)
  const ends = words.length > 1 ? [words[0], words[words.length - 1]] : words
  // Spread, so an emoji or a rare character isn't cut in half.
  return ends.map((w) => [...w][0].toUpperCase()).join("")
}

/** Their picture, or their initials when there's none or it doesn't load. */
export function UserAvatar({ user, image = user?.image, className }: { user: Pick<User, "name" | "image"> | null; image?: string | null; className?: string }) {
  return (
    <Avatar aria-hidden className={className}>
      {/* Google refuses its photos to pages that say where they are. */}
      {image && <AvatarImage src={image} alt="" referrerPolicy="no-referrer" draggable={false} />}
      <AvatarFallback className="bg-neutral-600 text-[length:inherit] text-white">{(user && initials(user.name)) || <UserIcon className="size-1/2" />}</AvatarFallback>
    </Avatar>
  )
}
