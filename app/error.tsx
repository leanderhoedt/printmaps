"use client" // Error boundaries must be Client Components

import { useEffect } from "react"

import { SystemPage } from "@/components/brand/system-page"
import { Button } from "@/components/ui/button"

// Server errors arrive with a generic message and a digest only, so nothing private reaches the page. Copy: COPY §13.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <SystemPage
      eyebrow="Error"
      title="Something went wrong on our side."
      lede="Nothing you did caused this. Please try again."
    >
      <Button className="mt-8" onClick={() => retry()}>
        Try again
      </Button>
    </SystemPage>
  )
}
