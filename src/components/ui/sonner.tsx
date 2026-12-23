"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { t } from "@/lib/i18n"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, CircleXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      richColors
      containerAriaLabel={t("Notifications")}
      // On phones, above the buttons at the bottom of the sidebar.
      mobileOffset={{ bottom: 108 }}
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <CircleXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          // Green when it worked, orange for a warning, red when it failed, and the sky's blue for news and waiting.
          "--info-bg": "light-dark(oklch(0.94 0.045 240), oklch(0.28 0.05 240))",
          "--info-border": "light-dark(oklch(0.83 0.1 240), oklch(0.42 0.08 240))",
          "--info-text": "light-dark(oklch(0.45 0.17 255), oklch(0.88 0.08 240))",
          "--success-bg": "light-dark(oklch(0.93 0.08 155), oklch(0.28 0.05 155))",
          "--success-border": "light-dark(oklch(0.8 0.13 155), oklch(0.42 0.08 155))",
          "--success-text": "light-dark(oklch(0.4 0.11 152), oklch(0.88 0.08 155))",
          "--warning-bg": "light-dark(oklch(0.93 0.07 70), oklch(0.28 0.05 65))",
          "--warning-border": "light-dark(oklch(0.8 0.14 62), oklch(0.42 0.08 65))",
          "--warning-text": "light-dark(oklch(0.45 0.13 48), oklch(0.88 0.08 65))",
          "--error-bg": "light-dark(oklch(0.93 0.05 20), oklch(0.28 0.05 22))",
          "--error-border": "light-dark(oklch(0.79 0.12 20), oklch(0.42 0.08 22))",
          "--error-text": "light-dark(oklch(0.45 0.18 27), oklch(0.88 0.08 22))",
        } as React.CSSProperties
      }
      toastOptions={{
        closeButtonAriaLabel: t("Close"),
        classNames: {
          toast: "cn-toast",
          // Sonner has no color of its own for these.
          loading: "[--normal-bg:var(--info-bg)] [--normal-border:var(--info-border)] [--normal-text:var(--info-text)]",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
