"use client"

import { SearchIcon } from "lucide-react"
import { useRouter } from "next/navigation"
import { useEffect, useId, useRef, useState, type ReactNode } from "react"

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
import { suggestUrl } from "@/lib/discovery/suggest-url"
import { keptView } from "@/lib/map/shell"
import exploreMessages from "@/messages/en/explore.json"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

/*
 * The Explore search (tickets 08, 12, 19): a native GET form, so it works without JavaScript and every search is a link
 * (FR-008); the server reads the text as a place, specialties and a shop name. With JavaScript it is a combobox
 * (COMPONENT-STATES §2): 250 ms after typing stops it asks the server for suggestions (places, specialties, shops, each
 * with its kind; with the page's searched place and map view, which give the search's country), after a first option
 * that searches the text as typed. That option is chosen again with every key typed, so Enter searches the text; on a
 * suggestion, Enter opens it; Esc closes the list. With no suggestion for the text, an option offers to add a shop.
 * Without the list, Enter submits the form as without JavaScript. While the next page loads the button says so (COPY
 * §5); a page restored from the back-forward cache starts idle again.
 */
const m = messages.explore
const KINDS = ["place", "specialty", "shop"] as const
const ADD_SHOP = "/add-shop"

/**
 * `value`: what the box shows, the searched place's name or the text (ticket 12: one box for places and shop names).
 * `landing`: the landing's words (COPY §3) and layout: the box on its own row, then the button with its word on every
 * width and `aside` beside it (ticket 23).
 */
export function SearchForm({
  value,
  className,
  landing,
  aside,
}: {
  value: string
  className?: string
  landing?: { label: string; placeholder: string; submit: string }
  aside?: ReactNode
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [text, setText] = useState(value)
  // The last answer, with the text it answers: "no suggestion" shows only for the text typed, never before its answer.
  const [answer, setAnswer] = useState<{ query: string; suggestions: Suggestion[] }>({
    query: "",
    suggestions: [],
  })
  const [open, setOpen] = useState(false)
  const form = useRef<HTMLFormElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const id = useId()
  useEffect(() => {
    const reset = () => setPending(false)
    window.addEventListener("pageshow", reset)
    return () => window.removeEventListener("pageshow", reset)
  }, [])
  // The search keeps the visit's List view (ticket 91): it loads a page, which starts from its own link alone (R-103).
  useEffect(() => {
    const el = form.current!
    const carry = (e: FormDataEvent) => {
      if (keptView() === "list") e.formData.set("view", "list")
    }
    el.addEventListener("formdata", carry)
    return () => el.removeEventListener("formdata", carry)
  }, [])
  // The server suggests; nothing is filtered or ranked here.
  useEffect(() => {
    const query = text.trim()
    if (query.length < 2) return
    const abort = new AbortController()
    const timer = setTimeout(() => {
      fetch(suggestUrl(query, location.search), { signal: abort.signal })
        .then((r) => (r.ok ? (r.json() as Promise<{ suggestions: Suggestion[] }>) : null))
        // No answer (the server failed) is not "no match": the list keeps only the search for the text.
        .then((body) => body && setAnswer({ query, suggestions: body.suggestions }))
        .catch(() => {}) // suggestions are a convenience: the box still submits
    }, 250)
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [text])
  const query = text.trim()
  const shown = open && query.length >= 2
  const suggestions = query.length >= 2 ? answer.suggestions : []
  const change = (next: string) => {
    setText(next)
    setOpen(true)
  }
  // The box is uncontrolled, so text typed before the page came alive stays (a slow phone): follow it.
  useEffect(() => {
    const typed = input.current?.value
    if (typed === undefined || typed === value) return
    setText(typed)
    if (document.activeElement === input.current) setOpen(true)
  }, [value])
  const go = (href: string) => {
    setOpen(false)
    if (href === location.pathname + location.search) return // already there: nothing loads
    setPending(true)
    router.push(href)
  }
  const label = landing?.label ?? m.searchLabel
  return (
    <form
      ref={form}
      action="/explore"
      method="get"
      role="search"
      data-landing={landing ? "" : undefined}
      className={cn("mt-8 grid max-w-reading gap-2 land:gap-0", className)}
      onSubmit={() => setPending(true)}
    >
      {/* Landscape phones (D-031): one search row, with the compact bar's visible inline label "Search" at the field's
      left (COMPONENT-STATES §2: never a visually hidden label only; globals.css places it). The full label stays in the
      name: a label that starts with the word keeps it; another follows it, read by screen readers only. */}
      <Label htmlFor={id} data-search-label>
        {label.startsWith(m.searchInline) ? (
          // One run of text: the label's flex gap never splits the word from the rest.
          <span>
            {m.searchInline}
            <span data-label-rest>{label.slice(m.searchInline.length)}</span>
          </span>
        ) : (
          <span>
            <span className="hidden land:inline">{m.searchInline} </span>
            <span data-label-rest>{label}</span>
          </span>
        )}
      </Label>
      <div
        className={cn(
          "flex flex-wrap gap-3 land:flex-nowrap land:gap-2",
          landing && "items-center sheet:flex-nowrap sheet:gap-2",
        )}
      >
        {/* The box and its list only: cmdk's keys never reach the Search button. */}
        <Command
          shouldFilter={false}
          loop
          className={cn(
            "min-w-0 flex-1 basis-60 max-md:basis-0 land:basis-0",
            landing && "basis-full max-md:basis-full sheet:basis-0",
          )}
        >
          <CommandInput
            ref={input}
            id={id}
            name="q"
            defaultValue={value}
            search={text}
            expanded={shown}
            onInput={(e) => change(e.currentTarget.value)}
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
            placeholder={landing?.placeholder ?? m.placeholder}
            maxLength={100} // MAX_TEXT (lib/discovery/query.ts), not imported: it would bring the parser into every page
          />
          {/* Always in the page (the box points at it); shown only while open, and kept open on a click. */}
          <CommandList
            label={m.suggestionsLabel}
            hidden={!shown}
            onMouseDown={(e) => e.preventDefault()}
            className="absolute inset-x-0 top-full z-(--z-popover) mt-1"
          >
            {/* First, and chosen again with every key typed: the search for the text as typed. */}
            <CommandGroup>
              <CommandItem value="?" onSelect={() => form.current?.requestSubmit()}>
                <SearchIcon aria-hidden="true" className="size-4" />
                <span className="min-w-0 flex-1 break-words">
                  {m.searchFor.replace("{text}", query)}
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
            ) : answer.query === query ? (
              // An option, so the arrow keys reach it: a listbox holds options only.
              <CommandGroup>
                <CommandItem value={ADD_SHOP} onSelect={() => go(ADD_SHOP)}>
                  <span className="min-w-0 flex-1 break-words">
                    <span className="text-muted-foreground">{m.noSuggestion}</span>{" "}
                    <span className="font-medium">{m.noSuggestionAdd}</span>
                  </span>
                </CommandItem>
              </CommandGroup>
            ) : null}
          </CommandList>
        </Command>
        <Button
          type="submit"
          aria-busy={pending || undefined}
          className={cn(landing && "max-md:w-full sheet:w-auto land:w-auto")}
        >
          {pending ? (
            <span className="spinner" aria-hidden="true" />
          ) : (
            // The landing's button says its words, except in the phone shells' one row with Filters (ticket 35, §3a).
            <SearchIcon
              aria-hidden="true"
              className={cn(landing && "hidden sheet:inline land:inline")}
            />
          )}
          {/* Phones keep the field, Search and Filters on one row: the icon, with the word for screen readers. */}
          <span className={cn(landing ? "sheet:sr-only" : "max-md:sr-only", "land:sr-only")}>
            {pending ? m.searching : (landing?.submit ?? m.submit)}
          </span>
        </Button>
        {aside}
      </div>
      <p role="status" className="t-caption min-h-5 max-md:sr-only land:sr-only">
        {pending
          ? m.pending
          : shown && suggestions.length
            ? m.suggestionsShown.replace("{n}", String(suggestions.length))
            : null}
      </p>
    </form>
  )
}
