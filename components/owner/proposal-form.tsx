"use client"

import { useActionState } from "react"

import { propose, type ProposalState } from "@/app/dashboard/shops/[id]/actions"
import { FormField as Field } from "@/components/forms/form-field"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { OwnerField } from "@/lib/owners"
import ownerMessages from "@/messages/en/owner.json"

/*
 * One field's proposal (ticket 48, COMPONENT-STATES §5 form rules): the error is linked to its field, the value
 * survives an error, and a sent proposal says it waits for an editor. The page shows the waiting value after it.
 */
const m = ownerMessages

export function ProposalForm({
  shop,
  field,
  multiline = false,
  type = "text",
}: {
  shop: string
  field: OwnerField
  multiline?: boolean
  type?: "text" | "url" | "email" | "tel"
}) {
  const [state, action, pending] = useActionState(propose, { status: "idle" } as ProposalState)
  const value = "value" in state ? state.value : ""
  const error =
    state.status === "invalid"
      ? state.error
      : state.status === "refused"
        ? m.errors.refused
        : state.status === "failed"
          ? m.errors.failed
          : undefined
  const id = `proposal-${field}`
  return (
    <form action={action} className="grid gap-3" noValidate>
      <input type="hidden" name="shop" value={shop} />
      <input type="hidden" name="field" value={field} />
      <Field id={id} label={m.fields[field]} hint={m.hints[field]} error={error}>
        {(aria) =>
          multiline ? (
            <Textarea {...aria} name="value" maxLength={500} rows={4} defaultValue={value} />
          ) : (
            <Input {...aria} name="value" type={type} maxLength={500} defaultValue={value} />
          )
        }
      </Field>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" variant="secondary" disabled={pending}>
          {pending ? m.proposing : m.propose}
        </Button>
        {state.status === "done" ? (
          <p role="status" className="text-(length:--fs-small)">
            {m.proposed}
          </p>
        ) : null}
      </div>
    </form>
  )
}
