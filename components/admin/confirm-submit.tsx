"use client"

import { useState, type ReactNode } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/*
 * A destructive submit behind a confirm dialog (ticket 25, COMPONENT-STATES §1 "Danger (admin)"): the form's own
 * checks run first, then the dialog asks; its confirm button submits that form (`form` names it, since the dialog is
 * rendered outside it). Esc and Cancel return focus to the button. Before JavaScript loads, the button submits as is.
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
  return (
    <>
      <Button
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
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{body}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="secondary">{cancel}</Button>
            </DialogClose>
            <Button type="submit" form={form} variant="destructive" onClick={() => setOpen(false)}>
              {confirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
