import { Button } from "@/components/ui/button"
import { t, useLang } from "@/lib/i18n"
import { chooseMetrics, useMetrics } from "@/lib/metrics"

/** Asks whether we may see how someone uses SkyHop. It never blocks the page, and saying no is as easy as saying yes. */
export function MetricsNotice() {
  useLang()
  const { asking } = useMetrics()
  if (!asking) return null
  return (
    <section
      aria-label={t("Privacy choices")}
      className="fixed inset-x-3 bottom-3 z-50 grid gap-3 rounded-2xl border border-border bg-popover p-4 text-popover-foreground shadow-lg transition-[opacity,translate] duration-300 ease-out sm:right-auto sm:left-4 sm:bottom-4 sm:w-90 starting:translate-y-3 starting:opacity-0 motion-reduce:starting:translate-y-0"
    >
      <p className="text-sm text-pretty">
        {t("May we use cookies to see how SkyHop is used? It helps us make it better. Your places and chats are never included.")}{" "}
        <a href="/privacy" className="underline underline-offset-3">
          {t("Privacy")}
        </a>
      </p>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="outline" className="pointer-coarse:h-10" onClick={() => chooseMetrics("no")}>
          {t("No, thanks")}
        </Button>
        <Button variant="outline" className="pointer-coarse:h-10" onClick={() => chooseMetrics("yes")}>
          {t("Yes, that's fine")}
        </Button>
      </div>
    </section>
  )
}
