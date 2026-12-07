"use client"

import { SlidersHorizontalIcon } from "lucide-react"
import Form from "next/form"
import { useEffect, useRef, useState } from "react"

import { FacetGroup, FilterSwitch, useHydrated } from "@/components/discovery/filter-fields"
import { FilterHint } from "@/components/discovery/filter-hint"
import { HiddenFields } from "@/components/discovery/hidden-fields"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  FILTER_KEYS,
  MAX_RADIUS_KM,
  searchFor,
  type DiscoveryQuery,
  type FacetOptions,
} from "@/lib/discovery/query"
import { format } from "@/lib/message-format"
import exploreMessages from "@/messages/en/explore.json"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

/*
 * The Explore filters (ticket 13, FR-007, COMPONENT-STATES §2): a GET form, so every filter is part of the link and
 * works without JavaScript; with it, applying is a client-side navigation (no full reload). From md, one disclosure per
 * group (native details, one open at a time) beside the in-house switch, the trade switch while it is offered (ticket
 * 62) and Apply. On phones, once the page runs, a
 * "Filters (n)" button opens a full-height sheet with every group, Reset and "Show {n} shops", counted live by
 * /api/shops; without JavaScript, phones get the same form as wider screens. The button is drawn by the server and the
 * choice made in CSS (`scripted:`, ticket 101), so the results below never move when the page starts running; a browser
 * without that media feature (Safari before 17) switches once the page runs, as before. A new
 * filter starts at the first page. The page remounts this form whenever the link's filters change, so it always shows
 * the link's state.
 */
const m = messages.explore.filters
const SHEET_FORM = "filter-sheet"

/**
 * The form's filters as /api/shops parameters (with the view, ticket 20), to count what applying them would list. The
 * scope is the link's, in km as the API takes it (ticket 12: a miles search's steps too); none when the API cannot
 * (40 mi is more than its largest radius), so the button then shows no count.
 */
function countQuery(form: HTMLFormElement, query: DiscoveryQuery) {
  if (query.wide) return null // too wide a view to count (geo-expansion ticket 18)
  const api = new URLSearchParams({ pageSize: "1" })
  const keys: readonly string[] = FILTER_KEYS
  if (query.place && !query.bbox) {
    const { radiusKm } = searchFor(query)
    if (radiusKm !== null && radiusKm > MAX_RADIUS_KM) return null
    api.set("radiusKm", String(radiusKm ?? "all"))
  }
  for (const [key, value] of new FormData(form)) {
    if (typeof value !== "string") continue
    if (
      key === "place" ||
      key === "q" ||
      key === "inHouse" ||
      key === "trade" ||
      key === "bbox" ||
      keys.includes(key)
    )
      api.append(key, value)
  }
  return api
}

function PhoneFilters({
  facets,
  query,
  keep,
  applied,
  total,
}: {
  facets: FacetOptions
  query: DiscoveryQuery
  keep: [string, string][]
  applied: number
  total: number | null
}) {
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState<number | null>(total)
  // Bumped on every change: the count follows once the changed controls have rendered their fields.
  const [edits, setEdits] = useState(0)
  // Reset remounts the groups with nothing chosen.
  const [reset, setReset] = useState(0)
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    if (!edits) return
    const form = document.getElementById(SHEET_FORM) as HTMLFormElement | null
    if (!form) return
    clearTimeout(pending.current)
    // A newer change, or closing the sheet, cancels this count: a late answer must not overwrite a newer one.
    const request = new AbortController()
    pending.current = setTimeout(async () => {
      try {
        const api = countQuery(form, query)
        if (!api) return // the count stays unknown, as `changed` left it
        const response = await fetch(`/api/shops?${api}`, { signal: request.signal })
        const total = response.ok ? ((await response.json()) as { total: number }).total : null
        if (!request.signal.aborted) setCount(total)
      } catch {
        if (!request.signal.aborted) setCount(null) // Show still applies; it just cannot say how many
      }
    }, 250)
    return () => {
      clearTimeout(pending.current)
      request.abort()
    }
  }, [edits, query])
  // However the sheet closes (Show, Esc, the close button), it opens again on the link's filters and their count.
  const close = () => {
    setOpen(false)
    setReset(0)
    setEdits(0)
    setCount(total)
  }
  const changed = () => {
    setCount(null)
    setEdits((n) => n + 1)
  }
  const show =
    count === null ? m.showResults : count === 1 ? m.showOne : format(m.showMany, { n: count })
  return (
    <Sheet open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <SheetTrigger asChild>
        <Button variant="secondary" className="justify-self-start" data-filters-trigger>
          <SlidersHorizontalIcon aria-hidden="true" />
          <span data-filters-label>{applied ? format(m.openCount, { n: applied }) : m.open}</span>
          {/* Landscape (ticket 34, §3a "Filters (icon, count badge)"): the label steps aside, the badge counts. */}
          {applied ? (
            <Badge data-filters-badge aria-hidden="true" className="hidden">
              {applied}
            </Badge>
          ) : null}
        </Button>
      </SheetTrigger>
      {/* Never taller than the screen: the sheet's base style sets the height to auto, which a plain h-dvh here does not
          beat, so the sheet used to grow past the top of a phone and hide the heading and the first choices. */}
      <SheetContent side="bottom" className="flex max-h-dvh flex-col">
        <SheetHeader>
          <SheetTitle>{m.title}</SheetTitle>
          <SheetDescription asChild>
            <FilterHint />
          </SheetDescription>
        </SheetHeader>
        <Form
          id={SHEET_FORM}
          action="/explore"
          scroll={false}
          onSubmit={close}
          className="flex min-h-0 flex-1 flex-col"
        >
          <HiddenFields fields={keep} />
          <div key={reset} className="grid flex-1 content-start gap-6 overflow-y-auto px-5.5 pb-6">
            {FILTER_KEYS.filter((key) => facets[key].length).map((key) => (
              <FacetGroup
                key={key}
                facets={facets}
                query={query}
                name={key}
                legendClassName="t-label mb-3"
                reset={reset > 0}
                onChange={changed}
              />
            ))}
            <FilterSwitch
              query={query}
              name="inHouse"
              id="sheet-in-house"
              reset={reset > 0}
              onChange={changed}
            />
            {facets.trade ? (
              <FilterSwitch
                query={query}
                name="trade"
                id="sheet-trade"
                reset={reset > 0}
                onChange={changed}
              />
            ) : null}
          </div>
          <SheetFooter className="border-t border-line bg-popover">
            <span role="status" className="sr-only">
              {count === null ? "" : show}
            </span>
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setReset((n) => n + 1)
                changed()
              }}
            >
              {m.reset}
            </Button>
            <Button type="submit">{show}</Button>
          </SheetFooter>
        </Form>
      </SheetContent>
    </Sheet>
  )
}

export function FilterForm({
  facets,
  query,
  keep,
  applied,
  total,
}: {
  facets: FacetOptions
  query: DiscoveryQuery
  /** The rest of the link (place, scope, view, sort, page size), as the server wrote it; never the cursor. */
  keep: [string, string][]
  /** How many filter values apply now. */
  applied: number
  /** What the current filters list, for the phone sheet's first count; null when nothing was searched. */
  total: number | null
}) {
  const hydrated = useHydrated() // the fallback where the `scripting` media feature is unknown
  return (
    <>
      <Form
        action="/explore"
        scroll={false}
        aria-label={m.title}
        className={cn(
          "flex flex-wrap items-start gap-3 max-md:basis-full scripted:max-md:hidden scripted:land:hidden",
          hydrated && "max-md:hidden land:hidden",
        )}
      >
        <HiddenFields fields={keep} />
        {FILTER_KEYS.filter((key) => facets[key].length).map((key) => {
          const chosen = query[key]?.length ?? 0
          return (
            <details key={key} name="filter-groups" className="group relative">
              <summary
                className={cn(
                  buttonVariants({ variant: "secondary", size: "sm" }),
                  "list-none group-open:bg-accent [&::-webkit-details-marker]:hidden",
                )}
              >
                {m[key]}
                {chosen ? <span className="t-label">({chosen})</span> : null}
              </summary>
              <div className={cn(panel, "absolute z-(--z-popover) mt-2 w-72 p-4 shadow-e1")}>
                <FacetGroup facets={facets} query={query} name={key} legendClassName="sr-only" />
              </div>
            </details>
          )
        })}
        {/* One slot for the switches, so a second one never pushes Apply under an open group. */}
        <div className="grid gap-2">
          <FilterSwitch query={query} name="inHouse" id="in-house" />
          {facets.trade ? <FilterSwitch query={query} name="trade" id="trade" /> : null}
        </div>
        <Button type="submit" size="sm">
          {m.apply}
        </Button>
        <FilterHint className="basis-full t-caption" />
      </Form>
      <div
        className={cn(
          "hidden scripted:grid scripted:md:hidden scripted:land:grid",
          hydrated && "grid md:hidden land:grid",
        )}
      >
        <PhoneFilters facets={facets} query={query} keep={keep} applied={applied} total={total} />
      </div>
    </>
  )
}

/**
 * Ticket 35 (COMPONENT-STATES §3a "Default"): the landing's Filters button in the phone shells, beside its search: the
 * same sheet, counted live, which shows the results in Explore. Only with JavaScript (without it the landing keeps its
 * process links), and only in the shells; drawn by the server so nothing moves when the page runs (ticket 101).
 */
export function ShellFilters({ facets, total }: { facets: FacetOptions; total: number }) {
  const hydrated = useHydrated() // the fallback where the `scripting` media feature is unknown
  return (
    <div
      className={cn(
        "hidden scripted:sheet:grid scripted:land:grid",
        hydrated && "sheet:grid land:grid",
      )}
    >
      <PhoneFilters facets={facets} query={{}} keep={[]} applied={0} total={total} />
    </div>
  )
}
