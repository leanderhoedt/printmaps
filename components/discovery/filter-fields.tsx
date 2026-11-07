import { CheckIcon } from "lucide-react"

import {
  FACETS,
  type DiscoveryQuery,
  type FacetOption,
  type FacetOptions,
} from "@/lib/discovery/query"
import { facetChip } from "@/lib/field-control"
import { messages } from "@/lib/messages"
import { cn } from "@/lib/utils"

/*
 * The filter controls (ticket 13, FR-007, COMPONENT-STATES §2), as native form controls so the filters are a GET form
 * that works without JavaScript: a chip per facet value (a group such as Offset is one chip, D-035), and the in-house
 * switch with its help. No hooks: the desktop popovers and the phone sheet both use these.
 */
const m = messages.explore.filters
type Choice = "region" | (typeof FACETS)[number]

export const FILTER_KEYS: Choice[] = [...FACETS, "region"]

/** The facet values to show as chips, by facet; region options carry no terms. */
export function optionsFor(facets: FacetOptions, key: Choice): Pick<FacetOption, "id" | "label">[] {
  return facets[key]
}

export function FacetChips({
  facets,
  query,
  name,
}: {
  facets: FacetOptions
  query: DiscoveryQuery
  name: Choice
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {optionsFor(facets, name).map((option) => (
        <label key={option.id} className={facetChip}>
          <input
            type="checkbox"
            name={name}
            value={option.id}
            defaultChecked={query[name]?.includes(option.id)}
            className="peer sr-only"
          />
          <CheckIcon
            aria-hidden="true"
            className="hidden size-4 peer-checked:block"
            strokeWidth={3}
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}

export function InHouseSwitch({ query, id }: { query: DiscoveryQuery; id: string }) {
  return (
    <div className="grid gap-1">
      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 font-medium">
        <input
          type="checkbox"
          role="switch"
          name="inHouse"
          value="1"
          defaultChecked={query.inHouse}
          aria-describedby={`${id}-help`}
          className="sr-only"
        />
        <span aria-hidden="true" className="switch-track" />
        {m.inHouse}
      </label>
      <p id={`${id}-help`} className="t-caption max-w-reading">
        {m.inHouseHelp}
      </p>
    </div>
  )
}

/** Every facet with something to choose, as fieldsets: the phone sheet's body. */
export function FilterFieldsets({
  facets,
  query,
}: {
  facets: FacetOptions
  query: DiscoveryQuery
}) {
  return (
    <>
      {FILTER_KEYS.filter((key) => facets[key].length).map((key) => (
        <fieldset key={key} className="grid gap-3">
          <legend className={cn("t-label mb-3")}>{m[key]}</legend>
          <FacetChips facets={facets} query={query} name={key} />
        </fieldset>
      ))}
      <InHouseSwitch query={query} id="sheet-in-house" />
    </>
  )
}
