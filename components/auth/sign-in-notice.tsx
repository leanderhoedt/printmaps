import { AlertBanner, minutesText } from "@/components/brand/alert-banner"
import type { SignInState } from "@/lib/auth/sign-in"
import { around } from "@/lib/message-format"
import authMessages from "@/messages/en/auth.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { auth: authMessages }

/** The sign-in form's error banner, if any. */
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
              around(messages.auth.limitedBody, "wait").join(minutesText(state.minutes)),
            ]
          : linkInvalid && state.status === "idle"
            ? [null, messages.auth.linkInvalid]
            : null
  if (!notice) return null
  const [title, body] = notice
  return <AlertBanner title={title}>{body}</AlertBanner>
}
