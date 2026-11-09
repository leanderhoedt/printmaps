import type { ReactNode } from "react"

import { Label } from "@/components/ui/label"

/*
 * A labelled form control with its hint and error linked by aria-describedby (COMPONENT-STATES §5 form rules), shared by
 * the public forms. The control gets its id and ARIA attributes through the render prop.
 */
export function FormField(props: {
  id: string
  label: string
  hint?: string
  error?: string
  children: (aria: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode
}) {
  const described = [props.hint && `${props.id}-hint`, props.error && `${props.id}-error`]
    .filter(Boolean)
    .join(" ")
  return (
    <div className="grid gap-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.hint ? (
        <p id={`${props.id}-hint`} className="text-(length:--fs-small) text-muted-foreground">
          {props.hint}
        </p>
      ) : null}
      {props.children({
        id: props.id,
        "aria-invalid": props.error ? true : undefined,
        "aria-describedby": described || undefined,
      })}
      {props.error ? (
        <p
          id={`${props.id}-error`}
          className="text-(length:--fs-small) font-medium text-destructive"
        >
          {props.error}
        </p>
      ) : null}
    </div>
  )
}
