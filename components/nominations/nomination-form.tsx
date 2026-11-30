"use client"

import Link from "next/link"
import { useActionState, useEffect, useRef, useState } from "react"

import { nominate } from "@/app/add-shop/actions"
import { AlertBanner, minutesText } from "@/components/brand/alert-banner"
import { FormField as Field } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { checkboxLabel } from "@/lib/field-control"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { around } from "@/lib/message-format"
import nominateMessages from "@/messages/en/nominate.json"
import type { Country } from "@/lib/countries"
import type { NominationField, NominationInput, NominationState } from "@/lib/nominations"
import { band } from "@/lib/surface"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { nominate: nominateMessages }

/*
 * The nomination form (ticket 26, COPY §5a, COMPONENT-STATES §5 form rules): errors are linked to their fields, with a
 * summary at the top that takes focus; the duplicate hint names a published listing only; the notification consent is
 * unchecked by default; a honeypot field is hidden from people and assistive technology.
 */
const m = messages.nominate

function Received({ shopName, restart }: { shopName: string; restart: () => void }) {
  const [before, after] = around(m.receivedBody, "shop")
  // The send button is gone; focus moves to the heading, so keyboard and screen reader users land on the answer.
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => heading.current?.focus(), [])
  return (
    <div role="status" className="grid max-w-reading justify-items-start gap-4">
      <h1 ref={heading} tabIndex={-1} className="t-h1 mt-4">
        {m.receivedTitle}
      </h1>
      <p className="t-lede">
        {before}
        <strong className="font-semibold">{shopName}</strong>
        {after}
      </p>
      <Button type="button" variant="secondary" onClick={restart}>
        {m.another}
      </Button>
    </div>
  )
}

function NominationFlow({ countries, restart }: { countries: Country[]; restart: () => void }) {
  const [state, action, pending] = useActionState(nominate, { status: "idle" } as NominationState)
  const summary = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (state.status === "invalid") summary.current?.focus()
  }, [state])
  if (state.status === "received") return <Received shopName={state.shopName} restart={restart} />

  const input: Partial<NominationInput> = "input" in state ? state.input : {}
  const errors: Partial<Record<NominationField, string>> =
    state.status === "invalid" ? state.errors : {}
  const [dupBefore, dupAfter] = around(m.duplicate, "shop")
  return (
    <>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="t-lede mt-4 max-w-reading">{m.lede}</p>
      <p className={`mt-6 max-w-reading text-(length:--fs-small) ${band}`}>{m.notice}</p>
      <form action={action} className="mt-8 grid max-w-reading gap-6" noValidate>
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

        <Field id="name" label={m.nameLabel} error={errors.name}>
          {(aria) => (
            <Input
              {...aria}
              name="name"
              required
              maxLength={120}
              autoComplete="off"
              defaultValue={input.name}
            />
          )}
        </Field>
        {/* Ticket 08: where the place is read; none chosen by default. */}
        <Field id="country" label={m.countryLabel} hint={m.countryHint}>
          {(aria) => (
            // As the checkbox below: React resets the form after an answer, so a new key keeps the choice.
            <NativeSelect
              key={input.country ?? ""}
              {...aria}
              name="country"
              defaultValue={input.country ?? ""}
              className="w-full"
            >
              <NativeSelectOption value="">{m.countryNone}</NativeSelectOption>
              {countries.map((c) => (
                <NativeSelectOption key={c.code} value={c.code}>
                  {c.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field id="place" label={m.placeLabel} hint={m.placeHint} error={errors.place}>
          {(aria) => (
            <Input
              {...aria}
              name="place"
              required
              maxLength={80}
              autoComplete="off"
              defaultValue={input.place}
            />
          )}
        </Field>
        <Field id="website" label={m.websiteLabel} error={errors.website}>
          {(aria) => (
            <Input
              {...aria}
              name="website"
              type="url"
              inputMode="url"
              maxLength={300}
              defaultValue={input.website}
            />
          )}
        </Field>
        <Field
          id="identification"
          label={m.identificationLabel}
          hint={m.identificationHint}
          error={errors.identification}
        >
          {(aria) => (
            <Textarea
              {...aria}
              name="identification"
              maxLength={1000}
              defaultValue={input.identification}
            />
          )}
        </Field>
        <Field id="context" label={m.contextLabel} error={errors.context}>
          {(aria) => (
            <Textarea {...aria} name="context" maxLength={2000} defaultValue={input.context} />
          )}
        </Field>
        <Field id="email" label={m.emailLabel} error={errors.email}>
          {(aria) => (
            <Input
              {...aria}
              name="email"
              type="email"
              autoComplete="email"
              maxLength={254}
              defaultValue={input.email}
            />
          )}
        </Field>
        <div className="grid gap-1">
          <Label className={checkboxLabel}>
            {/* React resets the form after each answer, and Radix resets the box to its first value: a new key
                remounts it with what was sent, so a tick survives an error. */}
            <Checkbox
              key={String(input.notify ?? false)}
              id="notify"
              name="notify"
              defaultChecked={input.notify ?? false}
              aria-describedby="notify-hint"
            />
            {m.notifyLabel}
          </Label>
          <p id="notify-hint" className="text-(length:--fs-small) text-muted-foreground">
            {m.notifyHint}
          </p>
        </div>
        {/* Honeypot: hidden from people and assistive technology; only bots fill it. */}
        <div aria-hidden="true" className="sr-only">
          <label>
            {m.honeypot}
            <input name="leave_blank" tabIndex={-1} autoComplete="off" defaultValue="" />
          </label>
        </div>

        {state.status === "duplicate" ? (
          <div className={`grid gap-3 ${band}`} role="status">
            <p>
              {dupBefore}
              <strong className="font-semibold">{state.shop.name}</strong>
              {dupAfter}
            </p>
            <Link
              href={`/shops/${state.shop.slug}`}
              className="text-link underline underline-offset-3"
            >
              {m.duplicateView}
            </Link>
            <input type="hidden" name="confirm_new" value={state.shop.slug} />
          </div>
        ) : null}
        <Button type="submit" disabled={pending} className="justify-self-start">
          {pending ? m.sending : state.status === "duplicate" ? m.duplicateSend : m.submit}
        </Button>
      </form>
    </>
  )
}

/** "Suggest another shop" starts again with an empty form. */
export function NominationForm({ countries }: { countries: Country[] }) {
  const [round, setRound] = useState(0)
  return <NominationFlow key={round} countries={countries} restart={() => setRound((r) => r + 1)} />
}
