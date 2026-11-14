"use client"

import * as React from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react"

import { LANDSCAPE } from "@/lib/map/shell"
import { TOAST_DURATION_MS } from "@/lib/toast"

/*
 * shadcn/ui Sonner, restyled to the brand toast (COMPONENT-STATES §6, atlas.css §15): ink fill, paper text, control radius,
 * --e-1 shadow; bottom-left on desktop, bottom-centre on phones (up to 767px, and in landscape up to 500px tall);
 * auto-dismiss after 5s. Errors are a panel with an
 * --error border and icon, so they differ by more than colour, and they persist (see lib/toast.tsx, the only way to raise one).
 * Sonner ships its own specificity, so overrides use Tailwind's important modifier (trailing "!").
 * Colour scheme: the tokens follow the system preference, so the Sonner theme is "system" too.
 */
// Phones, and landscape phones (ticket 34), where bottom-left would cover the results panel.
const CENTRED = `(max-width: 767px), ${LANDSCAPE}`

function useIsPhone() {
  return React.useSyncExternalStore(
    (notify) => {
      const query = window.matchMedia(CENTRED)
      query.addEventListener("change", notify)
      return () => query.removeEventListener("change", notify)
    },
    () => window.matchMedia(CENTRED).matches,
    () => false,
  )
}

const Toaster = ({ ...props }: ToasterProps) => {
  const phone = useIsPhone()

  return (
    <Sonner
      theme="system"
      className="toaster group"
      position={phone ? "bottom-center" : "bottom-left"}
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4 text-destructive" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          "--normal-bg": "var(--ink)",
          "--normal-text": "var(--paper)",
          "--normal-border": "var(--ink)",
          "--border-radius": "var(--r-control)",
          zIndex: "var(--z-toast)",
        } as React.CSSProperties
      }
      toastOptions={{
        duration: TOAST_DURATION_MS,
        classNames: {
          toast: "min-h-12! gap-3! px-4! py-3! font-sans! text-(length:--fs-small)! shadow-e1!",
          error: "border-destructive! bg-card! text-foreground! shadow-none!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
