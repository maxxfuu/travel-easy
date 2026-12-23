import { EllipsisIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { PromptInputAction } from "@/components/ui/prompt-input"
import { t } from "@/lib/i18n"
// From lobehub/lobe-icons (MIT). OpenAI's own logo is black.
import claude from "./logos/claude.svg"
import deepseek from "./logos/deepseek.svg"
import google from "./logos/google.svg"
import mistral from "./logos/mistral.svg"
import openai from "./logos/openai.svg"
import qwen from "./logos/qwen.svg"

const MODELS = [
  { name: "Claude Opus 5.6", logo: claude },
  { name: "Claude Sonnet 5.6", logo: claude },
  { name: "GPT-6.3 Astra", logo: openai },
  { name: "GPT-6.2 Sol", logo: openai },
  { name: "Gemini 4 Argon", logo: google },
  { name: "Gemini 3.8 Flash", logo: google },
  { name: "DeepSeek V4.1 Flash", logo: deepseek },
  { name: "Qwen4-Max", logo: qwen },
  { name: "Mistral Large 4", logo: mistral },
]

/** Which AI answers. None of them can yet, so all are grayed out. */
export function ChatModels({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <PromptInputAction tooltip={t("Choose a model")}>
        <DropdownMenuTrigger render={<Button variant="outline" size="icon" className="rounded-full pointer-coarse:size-10" aria-label={t("Choose a model")} />}>
          <EllipsisIcon />
        </DropdownMenuTrigger>
      </PromptInputAction>
      {/* A press in here isn't one on the box, which would start writing. */}
      <DropdownMenuContent side="top" sideOffset={8} className="w-60" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex justify-between gap-2">
            {t("Models")}
            <span className="font-normal">{t("Not available yet")}</span>
          </DropdownMenuLabel>
          {MODELS.map(({ name, logo }) => (
            <DropdownMenuItem key={name} disabled className="gap-2.5 py-1.5 text-muted-foreground data-disabled:opacity-100 pointer-coarse:py-2.5">
              <img src={logo} alt="" width={18} height={18} className="size-4.5 opacity-75" />
              <span className="opacity-70">{name}</span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
