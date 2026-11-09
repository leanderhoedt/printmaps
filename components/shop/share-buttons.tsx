"use client"

import { CopyIcon, Share2Icon } from "lucide-react"
import { useSyncExternalStore } from "react"

import { Button } from "@/components/ui/button"
import shareMessages from "@/messages/en/share.json"
import { toast } from "@/lib/toast"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { share: shareMessages }

// Ticket 24: Copy link, and Share… only where the browser has a share sheet (known only in the browser, so the server
// renders without it). Copy success and failure go through lib/toast; a cancelled share says nothing.
const m = messages.share
const noSubscribe = () => () => {}

export function ShareButtons({ title, text, url }: { title: string; text: string; url: string }) {
  const canShare = useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  )

  async function copy() {
    try {
      await navigator.clipboard.writeText(url)
      toast.success(m.copied)
    } catch {
      toast.error(m.copyFailed)
    }
  }

  async function share() {
    try {
      await navigator.share({ title, text, url })
    } catch {
      // Cancelled or refused: nothing to report.
    }
  }

  return (
    <div className="mt-3 grid gap-3">
      <Button type="button" variant="secondary" className="justify-start" onClick={copy}>
        <CopyIcon aria-hidden="true" />
        {m.copy}
      </Button>
      {canShare ? (
        <Button type="button" variant="secondary" className="justify-start" onClick={share}>
          <Share2Icon aria-hidden="true" />
          {m.share}
        </Button>
      ) : null}
    </div>
  )
}
