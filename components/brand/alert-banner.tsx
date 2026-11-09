import { CircleAlertIcon } from "lucide-react"
import type { ReactNode } from "react"

import { around } from "@/lib/message-format"
import authMessages from "@/messages/en/auth.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { auth: authMessages }

/** Error banner (COMPONENT-STATES §6): error rule, icon, plain text; the form around it is the recovery action. */
export function AlertBanner({
  title,
  children,
  id,
}: {
  title?: ReactNode
  children?: ReactNode
  /** For `aria-describedby` on the fields the error belongs to (docs/02: invalid fields link their message). */
  id?: string
}) {
  return (
    <div
      id={id}
      role="alert"
      className="flex gap-3 border-l-4 border-destructive bg-card px-4 py-3"
    >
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
