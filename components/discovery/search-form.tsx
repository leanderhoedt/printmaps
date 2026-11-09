"use client"

import { SearchIcon } from "lucide-react"
import { useEffect, useState } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import exploreMessages from "@/messages/en/explore.json"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

/*
 * The Explore search (ticket 08): a native GET form, so it works without JavaScript and every search is a link
 * (FR-008). With JavaScript it shows the loading state while the next page loads (COMPONENT-STATES §1 primary button:
 * "Searching…" with a spinner and aria-busy; COPY §5 status "Finding shops…"). A page restored from the back-forward
 * cache starts idle again.
 */
const m = messages.explore

/** `value`: what the box shows, the searched place's name or the text (ticket 12: one box for places and shop names). */
export function SearchForm({ value, className }: { value: string; className?: string }) {
  const [pending, setPending] = useState(false)
  useEffect(() => {
    const reset = () => setPending(false)
    window.addEventListener("pageshow", reset)
    return () => window.removeEventListener("pageshow", reset)
  }, [])
  return (
    <form
      action="/explore"
      method="get"
      role="search"
      className={cn("mt-8 grid max-w-reading gap-2", className)}
      onSubmit={() => setPending(true)}
    >
      <Label htmlFor="q">{m.searchLabel}</Label>
      <div className="flex flex-wrap gap-3">
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={value}
          placeholder={m.placeholder}
          autoComplete="off"
          maxLength={100} // MAX_TEXT (lib/discovery/query.ts), not imported: it would bring the parser into every page
          className="min-w-0 flex-1 basis-60 max-md:basis-0"
        />
        <Button type="submit" aria-busy={pending || undefined}>
          {pending ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            <SearchIcon aria-hidden="true" />
          )}
          {/* Phones keep the field, Search and Filters on one row: the icon, with the word for screen readers. */}
          <span className="max-md:sr-only">{pending ? m.searching : m.submit}</span>
        </Button>
      </div>
      <p role="status" className="t-caption min-h-5 max-md:sr-only">
        {pending ? m.pending : null}
      </p>
    </form>
  )
}
