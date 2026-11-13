"use client"

import { startTransition, useActionState, useState, type FormEvent } from "react"

import { AlertBanner } from "@/components/brand/alert-banner"
import { FormField } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { checkboxLabel, fieldError } from "@/lib/field-control"
import type { UploadState } from "@/lib/media/upload"
import { cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"
import mediaMessages from "@/messages/en/media.json"

// Only the namespace this module shows, so a client bundle carries no other strings (lib/messages.ts).
const m = mediaMessages

/** As lib/media/process.ts: checked here only so a large file is not sent for nothing. */
const MAX_BYTES = 4 * 1024 * 1024
const KINDS = ["photo", "logo"] as const
const LICENCES = ["own_work", "licensed", "permission"] as const
const USES = ["profile", "share_assets", "press"] as const

/*
 * Ticket 50 (FR-016): adding a logo or photo with its rights, for an owner (the dashboard) or an editor (a listing's
 * admin page). The server checks everything again, decodes the file and strips its metadata; this form only keeps what
 * was typed through an error (the answer carries it back) and refuses a file over 4 MB before sending it.
 */
export function MediaUploadForm({
  listing,
  action,
}: {
  listing: string
  action: (state: UploadState, form: FormData) => Promise<UploadState>
}) {
  const [state, submit, pending] = useActionState(action, { status: "idle" } as UploadState)
  const [tooLarge, setTooLarge] = useState(false)
  const values = state.values ?? {}
  const text = (f: string) => (typeof values[f] === "string" ? (values[f] as string) : "")
  const uses = Array.isArray(values.allowedUses) ? values.allowedUses : ["profile"]
  const invalid = (f: keyof typeof m.errors) =>
    state.status === "invalid" && state.invalid?.includes(f) ? m.errors[f] : undefined
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const file = form.get("file")
    const big = file instanceof File && file.size > MAX_BYTES
    setTooLarge(big)
    if (!big) startTransition(() => submit(form))
  }
  const problem = tooLarge ? "too_large" : state.status === "problem" ? state.problem : undefined
  // A new answer remounts the fields with what was sent (React resets a form after its action).
  const key = JSON.stringify(values)
  return (
    <form
      onSubmit={onSubmit}
      aria-busy={pending || undefined}
      aria-labelledby="media-form-title"
      className={cn(panel, "grid gap-5 p-6")}
    >
      <h2 id="media-form-title" className={cardTitle}>
        {m.formTitle}
      </h2>
      <input type="hidden" name="listing" value={listing} />
      <div key={key} className="grid gap-5 md:grid-cols-2">
        <FormField id="media-kind" label={m.fields.kind} error={invalid("kind")}>
          {(aria) => (
            <NativeSelect
              {...aria}
              name="kind"
              required
              defaultValue={text("kind") || "photo"}
              className="w-full"
            >
              {KINDS.map((k) => (
                <NativeSelectOption key={k} value={k}>
                  {m.kinds[k]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField
          id="media-file"
          label={m.fields.file}
          hint={m.hints.file}
          error={problem ? m.problems[problem] : undefined}
        >
          {(aria) => (
            <Input
              {...aria}
              name="file"
              type="file"
              required
              accept="image/jpeg,image/png,image/webp,image/gif"
            />
          )}
        </FormField>
        <div className="md:col-span-2">
          <FormField
            id="media-alt"
            label={m.fields.altText}
            hint={m.hints.altText}
            error={invalid("altText")}
          >
            {(aria) => (
              <Textarea
                {...aria}
                name="altText"
                required
                rows={2}
                maxLength={300}
                defaultValue={text("altText")}
              />
            )}
          </FormField>
        </div>
        <FormField
          id="media-holder"
          label={m.fields.rightsHolder}
          hint={m.hints.rightsHolder}
          error={invalid("rightsHolder")}
        >
          {(aria) => (
            <Input
              {...aria}
              name="rightsHolder"
              required
              maxLength={200}
              defaultValue={text("rightsHolder")}
            />
          )}
        </FormField>
        <FormField id="media-licence" label={m.fields.licence} error={invalid("licence")}>
          {(aria) => (
            <NativeSelect
              {...aria}
              name="licence"
              required
              defaultValue={text("licence")}
              className="w-full"
            >
              <NativeSelectOption value="" disabled>
                {m.choose}
              </NativeSelectOption>
              {LICENCES.map((l) => (
                <NativeSelectOption key={l} value={l}>
                  {m.licences[l]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          )}
        </FormField>
        <FormField
          id="media-credit"
          label={m.fields.attribution}
          hint={m.hints.attribution}
          error={invalid("attribution")}
        >
          {(aria) => (
            <Input
              {...aria}
              name="attribution"
              maxLength={200}
              defaultValue={text("attribution")}
            />
          )}
        </FormField>
        <FormField
          id="media-consent"
          label={m.fields.consent}
          hint={m.hints.consent}
          error={invalid("consent")}
        >
          {(aria) => (
            <Input {...aria} name="consent" maxLength={500} defaultValue={text("consent")} />
          )}
        </FormField>
        <fieldset
          className="grid gap-1 md:col-span-2"
          aria-describedby={`media-uses-hint${invalid("allowedUses") ? " media-uses-error" : ""}`}
        >
          <legend className="font-semibold">{m.fields.allowedUses}</legend>
          <p id="media-uses-hint" className="text-(length:--fs-small) text-muted-foreground">
            {m.hints.allowedUses}
          </p>
          {USES.map((u) => (
            <Label key={u} className={checkboxLabel}>
              <Checkbox name="allowedUses" value={u} defaultChecked={uses.includes(u)} />
              {m.uses[u]}
            </Label>
          ))}
          {invalid("allowedUses") ? (
            <p id="media-uses-error" className={fieldError}>
              {m.errors.allowedUses}
            </p>
          ) : null}
        </fieldset>
      </div>
      <Button type="submit" disabled={pending} className="justify-self-start">
        {pending ? m.pending : m.submit}
      </Button>
      {state.status === "added" ? <p role="status">{m.added}</p> : null}
      {state.status === "erased" || state.status === "rate" ? (
        <AlertBanner>{m[state.status]}</AlertBanner>
      ) : null}
      {state.status === "failed" || state.status === "refused" ? (
        <AlertBanner>{m.failed}</AlertBanner>
      ) : null}
      {state.status === "unavailable" ? <AlertBanner>{m.unavailable}</AlertBanner> : null}
    </form>
  )
}
