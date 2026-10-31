"use client"

import { useActionState } from "react"

import {
  enrol,
  finishSetup,
  verify,
  type CodeError,
  type CodeState,
  type EnrolState,
} from "@/app/admin/mfa/actions"
import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { messages } from "@/lib/messages"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 16 (D-043): adding an authenticator with the operator's set-up code, finishing a factor added without one, and
// the challenge at each admin sign-in (COMPONENT-STATES §1 button and field states, §6 error banner). The server decides
// every step (app/admin/mfa/actions.ts).
const m = messages.admin.mfa
const ERRORS: Record<CodeError, string> = {
  format: m.codeFormat,
  invalid: m.codeInvalid,
  setup: m.setupInvalid,
  failed: m.failed,
}

const ERROR_ID = "mfa-error"

/** One error in a banner above the form; the field it belongs to is marked invalid and points to it. */
function FormError({ error }: { error?: CodeError }) {
  return error ? <AlertBanner id={ERROR_ID}>{ERRORS[error]}</AlertBanner> : null
}

function CodeField({ invalid }: { invalid?: boolean }) {
  return (
    <div className="grid max-w-60 gap-2">
      <Label htmlFor="code">{m.codeLabel}</Label>
      <Input
        id="code"
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9 ]*"
        maxLength={7}
        required
        className="font-mono"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? ERROR_ID : undefined}
      />
    </div>
  )
}

function SetupCodeField({ invalid }: { invalid?: boolean }) {
  return (
    <div className="grid max-w-80 gap-2">
      <Label htmlFor="setupCode">{m.setupCodeLabel}</Label>
      <Input
        id="setupCode"
        name="setupCode"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        maxLength={20}
        required
        className="font-mono uppercase"
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `setupCode-hint ${ERROR_ID}` : "setupCode-hint"}
      />
      <p id="setupCode-hint" className="text-(length:--fs-small) text-muted-foreground">
        {m.setupCodeHint}
      </p>
    </div>
  )
}

export function EnrolForm() {
  const [state, action, pending] = useActionState(enrol, { status: "start" } as EnrolState)
  if (state.status === "start")
    return (
      <form action={action} className="mt-8 grid max-w-reading gap-5">
        <FormError error={state.error} />
        <SetupCodeField invalid={state.error === "setup" || state.error === "format"} />
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? m.checking : m.enrolStart}
        </Button>
      </form>
    )
  return (
    <form action={action} className={cn(panel, "mt-8 grid max-w-reading gap-5 p-6")}>
      <FormError error={state.error} />
      <p>{m.enrolScan}</p>
      {/* Supabase Auth draws the QR code as a black-on-white SVG data URL, holding the same key as the text below. It
          sits on the fixed light ground (D-041), so it scans in dark mode too. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={state.qr}
        alt={m.qrAlt}
        width={180}
        height={180}
        className="rounded-md bg-logo-ground p-2"
      />
      <p className="grid gap-1">
        <span className="t-label text-muted-foreground">{m.key}</span>
        <code className="font-mono break-all select-all">{state.secret}</code>
      </p>
      <CodeField invalid={state.error === "invalid" || state.error === "format"} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? m.checking : m.enrolConfirm}
      </Button>
    </form>
  )
}

export function FinishSetupForm() {
  const [state, action, pending] = useActionState(finishSetup, {} as CodeState)
  return (
    <form action={action} className="mt-8 grid max-w-reading gap-5">
      <FormError error={state.error} />
      <SetupCodeField invalid={state.error === "setup"} />
      <CodeField invalid={state.error === "invalid"} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? m.checking : m.finish}
      </Button>
    </form>
  )
}

export function ChallengeForm() {
  const [state, action, pending] = useActionState(verify, {} as CodeState)
  return (
    <form action={action} className="mt-8 grid max-w-reading gap-5">
      <FormError error={state.error} />
      <CodeField invalid={state.error !== undefined} />
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? m.checking : m.verify}
      </Button>
    </form>
  )
}
