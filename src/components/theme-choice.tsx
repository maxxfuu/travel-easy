import { setLook, useLook, type Look } from "@/lib/look"
import { t } from "@/lib/i18n"
import { cn } from "@/lib/utils"

/** The app in miniature: its sidebar, and a pin on the map. */
function Miniature({ dark, className }: { dark: boolean; className?: string }) {
  const [side, line, land, water, road] = dark ? ["#262626", "#525252", "#1f2937", "#17324d", "#374151"] : ["#fafafa", "#d4d4d4", "#e4efd9", "#7fb3f5", "#ffffff"]
  return (
    <svg viewBox="0 0 120 72" preserveAspectRatio="xMidYMid slice" aria-hidden className={cn("size-full", className)}>
      <rect width="120" height="72" fill={land} />
      <path d="M84 0c-6 18 8 26 2 42s4 20 0 30h34V0z" fill={water} />
      <path d="M36 50 88 30M62 0l10 72" stroke={road} strokeWidth="3" />
      <rect width="40" height="72" fill={side} />
      <rect x="7" y="9" width="18" height="4" rx="2" fill={line} />
      {[22, 32, 42].map((y) => (
        <rect key={y} x="7" y={y} width="26" height="5" rx="2.5" fill={line} opacity=".55" />
      ))}
      <path d="M67 22c-4 0-7 3-7 7 0 5 7 12 7 12s7-7 7-12c0-4-3-7-7-7z" fill="#ea4335" />
      <circle cx="67" cy="29" r="2.5" fill="#b31412" />
    </svg>
  )
}

export function ThemeChoice() {
  const { theme } = useLook()
  const options: { value: Look["theme"]; label: string }[] = [
    { value: "system", label: t("System") },
    { value: "light", label: t("Light") },
    { value: "dark", label: t("Dark") },
  ]
  return (
    <div role="radiogroup" aria-label={t("Theme")} className="grid grid-cols-3 gap-3">
      {options.map(({ value, label }) => (
        <label key={value} className="group grid cursor-pointer gap-2 text-center text-sm text-muted-foreground transition-colors duration-150 has-checked:font-medium has-checked:text-foreground">
          <input type="radio" name="theme" value={value} checked={theme === value} onChange={() => setLook({ theme: value })} className="peer sr-only" />
          <span className="relative block aspect-5/3 overflow-hidden rounded-lg ring-1 ring-border transition-[scale,box-shadow] duration-150 ease-out group-active:scale-[0.98] peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:outline-3 peer-focus-visible:outline-offset-3 peer-focus-visible:outline-ring/50 motion-reduce:group-active:scale-100">
            <Miniature dark={value === "dark"} className="absolute inset-0" />
            {value === "system" && <Miniature dark className="absolute inset-0 [clip-path:polygon(58%_0,100%_0,100%_100%,42%_100%)]" />}
          </span>
          {label}
        </label>
      ))}
    </div>
  )
}
