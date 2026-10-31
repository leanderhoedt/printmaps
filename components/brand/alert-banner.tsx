import { CircleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"

import { around, messages } from "@/lib/messages"

/** Error banner (COMPONENT-STATES §6): error rule, icon, plain text; the form around it is the recovery action. */
export function AlertBanner({ title, children }: { title?: ReactNode; children?: ReactNode }) {
  return (
    <div role="alert" className="flex gap-3 border-l-4 border-destructive bg-card px-4 py-3">
      <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
      <p>
        {title ? <strong className="block font-semibold">{title}</strong> : null}
        {children}
      </p>
    </div>
  )
}

/** "1 minute" or "{n} minutes", for a human-readable cooldown (COMPONENT-STATES §6 rate-limit notice). */
export const minutesText = (minutes: number) =>
  minutes === 1 ? messages.auth.minute : around(messages.auth.minutes, "n").join(String(minutes))
