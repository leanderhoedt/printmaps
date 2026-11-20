"use client" // Error boundaries must be Client Components

import { useEffect } from "react"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"
import systemMessages from "@/messages/en/system.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { system: systemMessages }

// Server errors arrive with a generic message and a digest only, so nothing private reaches the page. Copy: COPY §13.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <SystemPage
      kind="error"
      eyebrow={messages.system.errorEyebrow}
      title={messages.system.errorTitle}
      lede={messages.system.errorLede}
    >
      <Button className="mt-8" onClick={() => retry()}>
        {messages.system.errorAction}
      </Button>
    </SystemPage>
  )
}
