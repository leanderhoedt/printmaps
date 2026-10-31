import { CircleAlertIcon } from "lucide-react"

import type { SignInState } from "@/lib/auth/sign-in"
import { around, messages } from "@/lib/messages"

/** Error banner (COMPONENT-STATES §6): error rule, icon, plain text; the form below is the recovery action. */
export function SignInNotice({
  state,
  linkInvalid,
}: {
  state: SignInState
  linkInvalid?: boolean
}) {
  const notice =
    state.status === "send_failed"
      ? [messages.auth.failedTitle, messages.auth.failedBody]
      : state.status === "check_failed"
        ? [messages.auth.checkFailedTitle, messages.auth.checkFailedBody]
        : state.status === "rate_limited"
          ? [
              messages.auth.limitedTitle,
              around(messages.auth.limitedBody, "wait").join(
                state.minutes === 1
                  ? messages.auth.minute
                  : around(messages.auth.minutes, "n").join(String(state.minutes)),
              ),
            ]
          : linkInvalid && state.status === "idle"
            ? [null, messages.auth.linkInvalid]
            : null
  if (!notice) return null
  const [title, body] = notice
  return (
    <div role="alert" className="flex gap-3 border-l-4 border-destructive bg-card px-4 py-3">
      <CircleAlertIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-destructive" />
      <p>
        {title ? <strong className="block font-semibold">{title}</strong> : null}
        {body}
      </p>
    </div>
  )
}
