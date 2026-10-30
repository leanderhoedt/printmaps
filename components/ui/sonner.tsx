"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

/*
 * shadcn/ui Sonner, restyled to the brand toast (COMPONENT-STATES §6, atlas.css §15): ink fill, paper text, control radius,
 * --e-1 shadow, bottom-left. Errors switch to a panel fill with an --error border and icon, so they differ by more than colour.
 * Sonner ships its own specificity, so overrides use Tailwind's important modifier (trailing "!").
 */
const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position="bottom-left"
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
          <OctagonXIcon className="size-4 text-destructive" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--ink)",
          "--normal-text": "var(--paper)",
          "--normal-border": "var(--ink)",
          "--border-radius": "var(--r-control)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast:
            "min-h-12! gap-3! px-4! py-3! font-sans! text-(length:--fs-small)! shadow-e1!",
          error:
            "border-destructive! bg-card! text-foreground! shadow-none!",
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
