"use client"

import { SlidersHorizontalIcon } from "lucide-react"
import Form from "next/form"
import { useRef, useState, useSyncExternalStore } from "react"

import {
  FacetChips,
  FILTER_KEYS,
  FilterFieldsets,
  InHouseSwitch,
} from "@/components/discovery/filter-fields"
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
import type { DiscoveryQuery, FacetOptions } from "@/lib/discovery/query"
import { format, messages } from "@/lib/messages"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The Explore filters (ticket 13, FR-007, COMPONENT-STATES §2): a GET form, so every filter is part of the link and
 * works without JavaScript; with it, applying is a client-side navigation (no full reload). From md, one disclosure per
 * facet (native details, chips inside) beside the in-house switch and Apply. On phones, once the page runs, a
 * "Filters (n)" button opens a sheet with every facet, Reset and "Show {n} shops", counted live by /api/shops; before
 * that (or without JavaScript) phones get the same form as wider screens. A new filter starts at the first page.
 */
const m = messages.explore.filters
const noSubscription = () => () => {}

/** The form's filters as /api/shops parameters, to count what applying them would list. */
function countQuery(form: HTMLFormElement) {
  const api = new URLSearchParams({ pageSize: "1" })
  for (const [key, value] of new FormData(form)) {
    if (typeof value !== "string") continue
    if (key === "within") api.set("radiusKm", value)
    else if (key === "place" || key === "inHouse" || FILTER_KEYS.includes(key as never))
      api.append(key, value)
  }
  return api
}

function Kept({ keep }: { keep: [string, string][] }) {
  return keep.map(([name, value]) => (
    <input key={`${name}=${value}`} type="hidden" name={name} value={value} />
  ))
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
  total: number
}) {
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState<number | null>(total)
  const pending = useRef<ReturnType<typeof setTimeout>>(undefined)
  const recount = (form: HTMLFormElement) => {
    setCount(null)
    clearTimeout(pending.current)
    pending.current = setTimeout(async () => {
      try {
        const response = await fetch(`/api/shops?${countQuery(form)}`)
        setCount(response.ok ? ((await response.json()) as { total: number }).total : null)
      } catch {
        setCount(null) // the button still applies; it just cannot say how many
      }
    }, 250)
  }
  const show =
    count === null ? m.showResults : count === 1 ? m.showOne : format(m.showMany, { n: count })
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="secondary" className="justify-self-start">
          <SlidersHorizontalIcon aria-hidden="true" />
          {applied ? format(m.openCount, { n: applied }) : m.open}
        </Button>
      </SheetTrigger>
      <SheetContent side="bottom" className="max-h-[92dvh] grid-rows-[auto_minmax(0,1fr)]">
        <SheetHeader>
          <SheetTitle>{m.title}</SheetTitle>
          <SheetDescription>
            {m.hintAny} <b>{m.hintProcess}</b> · <b>{m.hintAll}</b> {m.hintRest}
          </SheetDescription>
        </SheetHeader>
        <Form
          action="/explore"
          scroll={false}
          onChange={(event) => recount(event.currentTarget)}
          onSubmit={() => setOpen(false)}
          className="grid min-h-0 grid-rows-[minmax(0,1fr)_auto]"
        >
          <Kept keep={keep} />
          <div className="grid content-start gap-6 overflow-y-auto px-[22px] pb-6">
            <FilterFieldsets facets={facets} query={query} />
          </div>
          <SheetFooter className="border-t border-line bg-popover">
            <Button
              type="button"
              variant="secondary"
              onClick={(event) => {
                const form = event.currentTarget.form!
                for (const input of form.querySelectorAll<HTMLInputElement>("input[type=checkbox]"))
                  input.checked = false
                recount(form)
              }}
            >
              {m.reset}
            </Button>
            <Button type="submit" aria-live="polite">
              {show}
            </Button>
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
  /** The rest of the link (place, scope, sort, page size), as the server wrote it; never the cursor. */
  keep: [string, string][]
  /** How many filter values apply now. */
  applied: number
  /** What the current filters list, for the phone sheet's first count. */
  total: number
}) {
  const hydrated = useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )
  return (
    <>
      <Form
        action="/explore"
        scroll={false}
        aria-label={m.title}
        // The page stays mounted across a client-side navigation: close the open popovers with the old choices.
        onSubmit={(event) => {
          for (const open of event.currentTarget.querySelectorAll("details[open]"))
            open.removeAttribute("open")
        }}
        className={cn("flex flex-wrap items-start gap-3", hydrated && "max-md:hidden")}
      >
        <Kept keep={keep} />
        {FILTER_KEYS.filter((key) => facets[key].length).map((key) => {
          const chosen = query[key]?.length ?? 0
          return (
            <details key={key} className="group relative">
              <summary
                className={cn(
                  buttonVariants({ variant: "secondary", size: "sm" }),
                  "list-none group-open:bg-accent [&::-webkit-details-marker]:hidden",
                )}
              >
                {m[key]}
                {chosen ? <span className="t-label">({chosen})</span> : null}
              </summary>
              <div
                className={cn(
                  panel,
                  "absolute z-(--z-popover) mt-2 grid w-[min(20rem,calc(100vw-2rem))] gap-3 p-4 shadow-e1",
                )}
              >
                <FacetChips facets={facets} query={query} name={key} />
              </div>
            </details>
          )
        })}
        <InHouseSwitch query={query} id="in-house" />
        <Button type="submit" size="sm">
          {m.apply}
        </Button>
      </Form>
      {hydrated ? (
        <div className="grid md:hidden">
          <PhoneFilters facets={facets} query={query} keep={keep} applied={applied} total={total} />
        </div>
      ) : null}
    </>
  )
}
