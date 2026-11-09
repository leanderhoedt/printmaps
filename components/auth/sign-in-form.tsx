"use client"

import { MailIcon } from "lucide-react"
import { useActionState, useEffect, useState, type ReactNode } from "react"

import { requestLink } from "@/app/login/actions"
import { SignInNotice } from "@/components/auth/sign-in-notice"
import { TurnstileField } from "@/components/auth/turnstile-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { fieldError } from "@/lib/field-control"
import type { SignInState } from "@/lib/auth/sign-in"
import { around } from "@/lib/message-format"
import authMessages from "@/messages/en/auth.json"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { auth: authMessages }

/*
 * The magic-link form (COMPONENT-STATES §5, approved claim.html "sent" step): default → sending → sent (state panel
 * with the contour field, "Send again" after 60 s with a countdown, "Use a different email") → failed (truthful,
 * nothing marked sent). The same "sent" answer whether or not the address has an account (docs/05).
 */
const RESEND_AFTER_S = 60

/** The page heading and lede (also the Suspense fallback on /login). */
export function SignInIntro({ title = messages.auth.title, lede = messages.auth.lede }) {
  return (
    <>
      <h1 className="t-h1 mt-4">{title}</h1>
      <p className="t-lede mt-4 max-w-reading">{lede}</p>
    </>
  )
}

function useCountdown(seconds: number) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    if (left <= 0) return
    const timer = setTimeout(() => setLeft(left - 1), 1_000)
    return () => clearTimeout(timer)
  }, [left])
  return left
}

/**
 * A number that changes with every answer from the server. A Turnstile token can be checked once, so each form keys its
 * widget on it and every submit after the first gets a fresh token (D-037).
 */
function useAttempt(state: SignInState) {
  const [attempt, setAttempt] = useState(0)
  const [seen, setSeen] = useState(state)
  if (seen !== state) {
    setSeen(state)
    setAttempt(attempt + 1)
  }
  return attempt
}

function LinkSent(props: {
  attempt: number
  email: string
  next?: string
  action: (form: FormData) => void
  pending: boolean
  restart: () => void
  contour: ReactNode
}) {
  const left = useCountdown(RESEND_AFTER_S)
  const [before, after] = around(messages.auth.sentBody, "email")
  const time = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
  return (
    <>
      <div
        role="status"
        className={cn(
          panel,
          "relative mt-4 grid max-w-reading justify-items-start gap-3 overflow-hidden p-8",
        )}
      >
        {props.contour}
        <MailIcon aria-hidden="true" className="relative size-8 text-cobalt" strokeWidth={1.5} />
        <h1 className="t-h1 relative">{messages.auth.sentTitle}</h1>
        <p className="t-lede relative">
          {before}
          <strong className="font-semibold">{props.email}</strong>
          {after}
        </p>
        <div className="relative mt-2 flex flex-wrap items-center gap-3">
          <form action={props.action}>
            <input type="hidden" name="email" value={props.email} />
            {props.next ? <input type="hidden" name="next" value={props.next} /> : null}
            <TurnstileField key={props.attempt} />
            <Button
              type="submit"
              variant="secondary"
              disabled={left > 0 || props.pending}
              aria-describedby={left > 0 ? "resend-wait" : undefined}
            >
              {props.pending ? messages.auth.sending : messages.auth.sendAgain}
            </Button>
          </form>
          {left > 0 ? (
            <span id="resend-wait" className="text-(length:--fs-small) text-muted-foreground">
              {around(messages.auth.resendIn, "time").join(time)}
            </span>
          ) : null}
          <Button type="button" variant="ghost" onClick={props.restart}>
            {messages.auth.differentEmail}
          </Button>
        </div>
      </div>
      <p className="mt-4 text-(length:--fs-small) text-muted-foreground">
        {messages.auth.sentHint}
      </p>
    </>
  )
}

function SignInFlow({
  linkInvalid,
  restart,
  contour,
  next,
  intro,
  hint,
}: {
  linkInvalid: boolean
  restart: () => void
  contour: ReactNode
  next?: string
  intro?: { title: string; lede: string }
  hint?: string
}) {
  const [state, action, pending] = useActionState(requestLink, { status: "idle" } as SignInState)
  const attempt = useAttempt(state)
  if (state.status === "sent")
    return (
      <LinkSent
        attempt={attempt}
        email={state.email}
        next={next}
        action={action}
        pending={pending}
        restart={restart}
        contour={contour}
      />
    )
  const invalid = state.status === "invalid"
  return (
    <>
      <SignInIntro {...intro} />
      <form action={action} className="mt-8 grid max-w-reading gap-5">
        {next ? <input type="hidden" name="next" value={next} /> : null}
        <SignInNotice state={state} linkInvalid={linkInvalid} />
        <div className="grid gap-2">
          <Label htmlFor="email">{messages.auth.emailLabel}</Label>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            defaultValue={"email" in state ? state.email : undefined}
            aria-invalid={invalid || undefined}
            aria-describedby={
              [invalid && "email-error", hint && "email-hint"].filter(Boolean).join(" ") ||
              undefined
            }
          />
          {hint ? (
            <p id="email-hint" className="text-(length:--fs-small) text-muted-foreground">
              {hint}
            </p>
          ) : null}
          {invalid ? (
            <p id="email-error" className={fieldError}>
              {messages.auth.invalidEmail}
            </p>
          ) : null}
        </div>
        <TurnstileField key={attempt} />
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? messages.auth.sending : messages.auth.submit}
        </Button>
      </form>
    </>
  )
}

/**
 * "Use a different email" starts the flow again with an empty form. `next` is where the mailed link continues after
 * signing in (a same-site path, checked on the server); a claim's sign-in step (ticket 33) brings its own `intro` and
 * field `hint`.
 */
export function SignInForm({
  linkInvalid,
  contour,
  next,
  intro,
  hint,
}: {
  linkInvalid: boolean
  contour: ReactNode
  next?: string
  intro?: { title: string; lede: string }
  hint?: string
}) {
  const [round, setRound] = useState(0)
  return (
    <SignInFlow
      key={round}
      linkInvalid={linkInvalid && round === 0}
      restart={() => setRound((r) => r + 1)}
      contour={contour}
      next={next}
      intro={intro}
      hint={hint}
    />
  )
}
