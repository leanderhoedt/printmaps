"use client"

import Form from "next/form"
import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { DiscoveryQuery } from "@/lib/discovery/query"
import { messages } from "@/lib/messages"

/*
 * The Sort select (ticket 15, COMPONENT-STATES §2): a native select in a GET form, so the order is part of the link and
 * Back restores it (FR-008). With JavaScript a change submits at once, as a client-side navigation that keeps the page
 * and focus where they are; without it, Apply submits. A new order starts at the first page. Distance needs a place.
 */
const m = messages.explore

export function SortForm({ query }: { query: DiscoveryQuery }) {
  const current = query.sort ?? "relevance"
  // The visitor's choice shows while its page loads; whenever the link changes (to theirs, or by Back), the link decides.
  const [choice, setChoice] = useState({ link: current, value: current })
  if (choice.link !== current) setChoice({ link: current, value: current })
  return (
    <Form action="/explore" scroll={false} className="flex flex-wrap items-center gap-2">
      {query.place ? <input type="hidden" name="place" value={query.place} /> : null}
      {query.place && query.within ? (
        <input type="hidden" name="within" value={String(query.within)} />
      ) : null}
      {query.pageSize ? <input type="hidden" name="pageSize" value={query.pageSize} /> : null}
      <Label htmlFor="sort">{m.sortLabel}</Label>
      <NativeSelect
        id="sort"
        name="sort"
        size="sm"
        value={choice.value}
        onChange={(event) => {
          setChoice({ link: current, value: event.currentTarget.value as typeof current })
          event.currentTarget.form?.requestSubmit()
        }}
      >
        <NativeSelectOption value="relevance">{m.sortRelevance}</NativeSelectOption>
        <NativeSelectOption value="distance" disabled={!query.place}>
          {query.place ? m.sortDistance : m.sortDistanceNoPlace}
        </NativeSelectOption>
        <NativeSelectOption value="name">{m.sortName}</NativeSelectOption>
      </NativeSelect>
      <noscript>
        <Button type="submit" variant="secondary" size="sm">
          {m.sortApply}
        </Button>
      </noscript>
    </Form>
  )
}
