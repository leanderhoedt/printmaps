"use client"

import { useRef, useState, type ReactNode } from "react"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"

/*
 * A destructive submit behind a confirmation (COMPONENT-STATES §1 "Danger (admin)", ticket 25; also an owner's step back,
 * ticket 49), on the shadcn
 * AlertDialog. The form's own checks run first, then the dialog asks. Confirming submits the form named by `form`
 * itself (requestSubmit) before the dialog closes, so the submission never depends on the button that is going away,
 * with or without motion. Esc and Cancel close it and return focus to the button. Before JavaScript loads, the button
 * submits as is.
 */
export function ConfirmSubmit({
  form,
  label,
  title,
  body,
  confirm,
  cancel,
}: {
  form: string
  label: string
  title: string
  body: ReactNode
  confirm: string
  cancel: string
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <Button
        ref={button}
        type="submit"
        variant="destructive"
        className="justify-self-start"
        onClick={(event) => {
          event.preventDefault()
          if (event.currentTarget.form?.reportValidity()) setOpen(true)
        }}
      >
        {label}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault() // no Radix trigger here: focus goes back to this button
            button.current?.focus()
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{body}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{cancel}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(event) => {
                event.preventDefault() // the form is submitted here, then the dialog closes
                ;(document.getElementById(form) as HTMLFormElement | null)?.requestSubmit()
                setOpen(false)
              }}
            >
              {confirm}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
