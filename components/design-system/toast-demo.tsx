"use client"

import { Button } from "@/components/ui/button"
import { toast } from "@/lib/toast"

/* Client island. Both toasts go through lib/toast: 5s auto-dismiss, errors persist with a close button. */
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
