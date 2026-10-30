"use client"

import { toast } from "sonner"

import { Button } from "@/components/ui/button"

/* Client island: the only interactive piece of the design-system page that needs its own state. */
export function ToastDemo() {
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" onClick={() => toast.success("Link copied")}>
        Show toast
      </Button>
      <Button
        variant="secondary"
        onClick={() =>
          toast.error("We couldn't send the email. Nothing was sent. Try again in a minute.")
        }
      >
        Show error toast
      </Button>
    </div>
  )
}
