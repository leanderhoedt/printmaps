"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef, useState } from "react"

import { report } from "@/app/report/[shopId]/actions"
import { AlertBanner, minutesText } from "@/components/brand/alert-banner"
import { FormField as Field } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { checkboxLabel, fieldError } from "@/lib/field-control"
import { around } from "@/lib/message-format"
import nominateMessages from "@/messages/en/nominate.json"
import reportMessages from "@/messages/en/report.json"
import type { ReportErrorField, ReportInput, ReportKind, ReportState } from "@/lib/reports"
import { underlineLink } from "@/lib/surface"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { nominate: nominateMessages, report: reportMessages }

/*
 * The correction and problem form (ticket 38, COPY §7, COMPONENT-STATES §5 form rules), as the nomination form: errors
 * linked to their fields under a summary that takes focus, the receipt unchecked by default, a honeypot hidden from
 * people and assistive technology. A correction names the detail and what it should say; a problem report says what is
 * wrong.
 */
const m = messages.report

export function ReportForm({
  shop,
  kind: initialKind = "correction",
}: {
  shop: { id: string; slug: string }
  kind?: ReportKind
}) {
  const [state, action, pending] = useActionState(report, { status: "idle" } as ReportState)
  const input: Partial<ReportInput> = "input" in state ? state.input : {}
  const [kind, setKind] = useState(input.kind || initialKind)
  const summary = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (state.status === "invalid") summary.current?.focus()
    // The send button is gone; focus moves to the answer.
    if (state.status === "received") heading.current?.focus()
  }, [state])

  if (state.status === "received")
    return (
      <div role="status" className="mt-8 grid max-w-reading justify-items-start gap-4">
        <h2 ref={heading} tabIndex={-1} className="t-h2">
          {m.receivedTitle}
        </h2>
        <p className="t-lede">
          {kind === "removal_privacy" ? m.receivedBodyRemoval : m.receivedBody}
        </p>
        <Link href={`/shops/${shop.slug}`} className={`text-link ${underlineLink}`}>
          {m.backToProfile}
        </Link>
      </div>
    )

  const errors: Partial<Record<ReportErrorField, string>> =
    state.status === "invalid" ? state.errors : {}
  const correction = kind === "correction"
  const removal = kind === "removal_privacy" // ticket 47: answered by email, so the address is required
  return (
    <form action={action} className="mt-8 grid max-w-reading gap-6" noValidate>
      <input type="hidden" name="shop" value={shop.id} />
      {state.status === "invalid" ? (
        <div ref={summary} tabIndex={-1}>
          <AlertBanner title={m.errorSummary}>
            {Object.entries(errors).map(([field, error]) => (
              <a key={field} href={`#${field}`} className="block underline underline-offset-3">
                {error}
              </a>
            ))}
          </AlertBanner>
        </div>
      ) : null}
      {state.status === "rate_limited" ? (
        <AlertBanner title={m.limitedTitle}>
          {around(m.limitedBody, "wait").join(minutesText(state.minutes))}
        </AlertBanner>
      ) : null}
      {state.status === "failed" ? (
        <AlertBanner title={m.failedTitle}>{m.failedBody}</AlertBanner>
      ) : null}

      <Field id="kind" label={m.kindLabel}>
        {(aria) => (
          // React resets the form after each answer, and a select resets to the option it mounted with (later
          // defaultValues are ignored): a new key remounts it with what was sent, as the checkbox below.
          <NativeSelect
            {...aria}
            key={input.kind}
            name="kind"
            defaultValue={kind}
            onChange={(event) => setKind(event.target.value)}
            className="w-full"
          >
            {Object.entries(m.kinds).map(([value, label]) => (
              <NativeSelectOption key={value} value={value}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
      </Field>
      {removal ? (
        // Ticket 92 (D-052): one personal detail, or the whole listing.
        <Field id="field" label={m.removalWhatLabel} hint={m.removalWhatHint} error={errors.field}>
          {(aria) => (
            <NativeSelect
              {...aria}
              key={input.field}
              name="field"
              defaultValue={input.field}
              className="w-full"
            >
              {Object.entries(m.removalWhat).map(([value, label]) => (
                <NativeSelectOption key={value} value={value === "listing" ? "" : value}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </Field>
      ) : null}
      {correction ? (
        <>
          <Field id="field" label={m.fieldLabel} error={errors.field}>
            {(aria) => (
              <NativeSelect
                {...aria}
                key={input.field}
                name="field"
                defaultValue={input.field || "name"}
                className="w-full"
              >
                {Object.entries(m.fields).map(([value, label]) => (
                  <NativeSelectOption key={value} value={value}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </Field>
          <Field id="value" label={m.valueLabel} error={errors.value}>
            {(aria) => (
              <Textarea
                {...aria}
                name="value"
                required
                maxLength={500}
                rows={3}
                defaultValue={input.value}
              />
            )}
          </Field>
        </>
      ) : null}
      <Field id="evidence" label={m.evidenceLabel} hint={m.evidenceHint} error={errors.evidence}>
        {(aria) => (
          <Input
            {...aria}
            name="evidence"
            type="url"
            inputMode="url"
            maxLength={2048}
            defaultValue={input.evidence}
          />
        )}
      </Field>
      <Field
        id="details"
        label={removal ? m.detailsLabelRemoval : m.detailsLabel}
        hint={correction ? undefined : removal ? m.detailsHintRemoval : m.detailsHintProblem}
        error={errors.details}
      >
        {(aria) => (
          <Textarea
            {...aria}
            name="details"
            required={!correction}
            maxLength={1000}
            rows={4}
            defaultValue={input.details}
          />
        )}
      </Field>
      <Field
        id="email"
        label={removal ? m.emailLabelRemoval : m.emailLabel}
        hint={removal ? m.emailHintRemoval : undefined}
        error={errors.email}
      >
        {(aria) => (
          <Input
            {...aria}
            name="email"
            type="email"
            autoComplete="email"
            required={removal}
            maxLength={254}
            defaultValue={input.email}
          />
        )}
      </Field>
      {removal ? null : (
        <div className="grid gap-1">
          <Label className={checkboxLabel}>
            {/* A new key remounts the box with what was sent, so a tick survives an error (see the nomination form). */}
            <Checkbox
              key={String(input.notify ?? false)}
              id="notify"
              name="notify"
              defaultChecked={input.notify ?? false}
              aria-invalid={errors.notify ? true : undefined}
              aria-describedby={errors.notify ? "notify-error" : undefined}
            />
            {m.notifyLabel}
          </Label>
          {errors.notify ? (
            <p id="notify-error" className={fieldError}>
              {errors.notify}
            </p>
          ) : null}
        </div>
      )}
      {/* Honeypot: hidden from people and assistive technology; only bots fill it. */}
      <div aria-hidden="true" className="sr-only">
        <label>
          {messages.nominate.honeypot}
          <input name="leave_blank" tabIndex={-1} autoComplete="off" defaultValue="" />
        </label>
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? m.sending : m.submit}
      </Button>
    </form>
  )
}
