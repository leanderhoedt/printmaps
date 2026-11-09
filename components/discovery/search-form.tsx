"use client"

import { SearchIcon } from "lucide-react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useRef, useState } from "react"

import { Button } from "@/components/ui/button"
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Label } from "@/components/ui/label"
import type { Suggestion } from "@/lib/discovery/suggest"
import exploreMessages from "@/messages/en/explore.json"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

/*
 * The Explore search (tickets 08, 12, 19): a native GET form, so it works without JavaScript and every search is a link
 * (FR-008); the server reads the text as a place, specialties and a shop name. With JavaScript it is a combobox
 * (COMPONENT-STATES §2): 250 ms after typing stops it asks the server for suggestions (places, specialties, shops, each
 * with its kind), after a first option that searches the text as typed. That option is chosen until the arrow keys
 * move, so Enter searches the text; on a suggestion, Enter opens it; Esc closes the list. Without the list, Enter
 * submits the form as without JavaScript. While the next page loads the button says so (COPY §5); a page restored
 * from the back-forward cache starts idle again.
 */
const m = messages.explore
const KINDS = ["place", "specialty", "shop"] as const

/** `value`: what the box shows, the searched place's name or the text (ticket 12: one box for places and shop names). */
export function SearchForm({ value, className }: { value: string; className?: string }) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [text, setText] = useState(value)
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [open, setOpen] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    const reset = () => setPending(false)
    window.addEventListener("pageshow", reset)
    return () => window.removeEventListener("pageshow", reset)
  }, [])
  // The server suggests; nothing is filtered or ranked here.
  useEffect(() => {
    const query = text.trim()
    if (query.length < 2) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      fetch(`/api/search/suggest?q=${encodeURIComponent(query)}`, { signal: abort.signal })
        .then((r) => (r.ok ? (r.json() as Promise<{ suggestions: Suggestion[] }>) : null))
        .then((answer) => setSuggestions(answer?.suggestions ?? []))
        .catch(() => {}) // suggestions are a convenience: the box still submits
    }, 250)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [text])
  const shown = open && text.trim().length >= 2
  const go = (href: string) => {
    setOpen(false)
    setPending(true)
    router.push(href)
  }
  return (
    <form
      ref={form}
      action="/explore"
      method="get"
      role="search"
      className={cn("mt-8 grid max-w-reading gap-2", className)}
      onSubmit={() => setPending(true)}
    >
      {/* Visible; cmdk gives the box its accessible name through its own label (it owns the input's id). */}
      <Label aria-hidden="true">{m.searchLabel}</Label>
      <Command shouldFilter={false} loop label={m.searchLabel}>
        <div className="flex flex-wrap gap-3">
          <div className="relative min-w-0 flex-1 basis-60 max-md:basis-0">
            <CommandInput
              name="q"
              value={text}
              // A value set without typing (autofill, a test driver) skips React's change tracking: follow it too.
              onInput={(e) => setText(e.currentTarget.value)}
              onValueChange={(next) => {
                setText(next)
                setOpen(true)
                if (next.trim().length < 2) setSuggestions([])
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setOpen(false)
                else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && !shown) {
                  setOpen(true)
                  e.stopPropagation() // the first press opens the list; the next ones move through it
                } else if (e.key === "Enter" && !shown) {
                  e.stopPropagation() // no list: the form submits the text, as without JavaScript
                }
              }}
              placeholder={m.placeholder}
              autoComplete="off"
              maxLength={100} // MAX_TEXT (lib/discovery/query.ts), not imported: it would bring the parser into every page
            />
            {/* Always in the page (the box points at it); shown only while open, and kept open on a click. */}
            <CommandList
              hidden={!shown}
              onMouseDown={(e) => e.preventDefault()}
              className="absolute inset-x-0 top-full z-(--z-popover) mt-1"
            >
              {/* First, and chosen until the arrows move: the search for the text as typed. */}
              <CommandGroup>
                <CommandItem
                  value={`?${text.trim()}`}
                  onSelect={() => form.current?.requestSubmit()}
                >
                  <SearchIcon aria-hidden="true" className="size-4" />
                  <span className="min-w-0 flex-1 break-words">
                    {m.searchFor.replace("{text}", text.trim())}
                  </span>
                </CommandItem>
              </CommandGroup>
              {suggestions.length ? (
                KINDS.map((kind) =>
                  suggestions.some((s) => s.kind === kind) ? (
                    <CommandGroup key={kind} heading={m.suggestionGroups[kind]}>
                      {suggestions
                        .filter((s) => s.kind === kind)
                        .map((s) => (
                          <CommandItem key={s.href} value={s.href} onSelect={() => go(s.href)}>
                            <span className="min-w-0 flex-1 break-words">{s.label}</span>
                            <span className="t-label text-muted-foreground">
                              {m.suggestionKinds[kind]}
                            </span>
                          </CommandItem>
                        ))}
                    </CommandGroup>
                  ) : null,
                )
              ) : (
                <p className="px-3 py-4 text-muted-foreground">
                  {m.noSuggestion}{" "}
                  <Link href="/add-shop" className="font-medium text-foreground">
                    {m.noSuggestionAdd}
                  </Link>
                </p>
              )}
            </CommandList>
          </div>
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
      </Command>
      <p role="status" className="t-caption min-h-5 max-md:sr-only">
        {pending
          ? m.pending
          : shown && suggestions.length
            ? m.suggestionsShown.replace("{n}", String(suggestions.length))
            : null}
      </p>
    </form>
  )
}
