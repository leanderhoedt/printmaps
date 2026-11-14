"use client"

import Form from "next/form"
import { useState } from "react"

import { HiddenFields } from "@/components/discovery/hidden-fields"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { Sort } from "@/lib/discovery/query"
import exploreMessages from "@/messages/en/explore.json"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { explore: exploreMessages }

/*
 * The Sort select (ticket 15, COMPONENT-STATES §2): a native select in a GET form, so the order is part of the link and
 * Back restores it (FR-008). With JavaScript a change submits at once, as a client-side navigation that keeps the page
 * and focus where they are, and says so while the list loads; without it, Apply submits. `keep` is the rest of the
 * link, as the server wrote it, so a new order starts at the first page of the same search. Distance needs a place.
 */
const m = messages.explore

export function SortForm({
  sort,
  hasPlace,
  keep,
  id = "sort",
}: {
  sort: Sort
  hasPlace: boolean
  keep: [string, string][]
  /** The select's id: a second copy on one page (the landscape panel's, ticket 34) needs its own. */
  id?: string
}) {
  // The visitor's choice shows while its page loads; whenever the link changes (to theirs, or by Back), the link decides.
  const [choice, setChoice] = useState({ link: sort, value: sort })
  if (choice.link !== sort) setChoice({ link: sort, value: sort })
  const pending = choice.value !== sort
  return (
    <Form
      action="/explore"
      scroll={false}
      aria-busy={pending || undefined}
      className="flex flex-wrap items-center gap-2"
    >
      <HiddenFields fields={keep} />
      <Label htmlFor={id}>{m.sortLabel}</Label>
      <NativeSelect
        id={id}
        name="sort"
        size="sm"
        value={choice.value}
        onChange={(event) => {
          setChoice({ link: sort, value: event.currentTarget.value as Sort })
          event.currentTarget.form?.requestSubmit()
        }}
      >
        <NativeSelectOption value="relevance">{m.sortRelevance}</NativeSelectOption>
        <NativeSelectOption value="distance" disabled={!hasPlace}>
          {hasPlace ? m.sortDistance : m.sortDistanceNoPlace}
        </NativeSelectOption>
        <NativeSelectOption value="name">{m.sortName}</NativeSelectOption>
      </NativeSelect>
      <noscript>
        <Button type="submit" variant="secondary" size="sm">
          {m.sortApply}
        </Button>
      </noscript>
      <span role="status" className="t-caption">
        {pending ? m.sorting : null}
      </span>
    </Form>
  )
}
