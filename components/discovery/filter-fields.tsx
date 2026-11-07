"use client"

import { CheckIcon } from "lucide-react"
import { useState, useSyncExternalStore } from "react"

import { Switch } from "@/components/ui/switch"
import { Toggle } from "@/components/ui/toggle"
import {
  filterIds,
  type DiscoveryQuery,
  type FacetOptions,
  type FilterKey,
} from "@/lib/discovery/query"
import { facetChip } from "@/lib/field-control"
import { around, messages } from "@/lib/messages"

/*
 * The filter controls (ticket 13, FR-007, COMPONENT-STATES §2). Once the page runs they are shadcn controls: each
 * value a Toggle chip (aria-pressed) carrying its value in a hidden field, in-house the Switch. Before that, and without
 * JavaScript, the same form renders native checkboxes styled the same way, so it is a working GET form (FR-010;
 * docs/02 "Tailwind and shadcn/ui integration", rule 9). Each group is a fieldset named by its legend.
 */
const m = messages.explore.filters
const noSubscription = () => () => {}

/** True once the page runs in the browser (false on the server and in the first, hydrating render). */
export const useHydrated = () =>
  useSyncExternalStore(
    noSubscription,
    () => true,
    () => false,
  )

/** The chips a group shows: its options, and a member a link chose on its own (TEST-SEAMS S1). */
function chipsFor(facets: FacetOptions, query: DiscoveryQuery, key: FilterKey) {
  const options: { id: string; label: string }[] = facets[key]
  const named = filterIds(facets, key).filter(
    (o) => query[key]?.includes(o.id) && !options.some((x) => x.id === o.id),
  )
  return [...options, ...named]
}

function Chip({
  name,
  id,
  label,
  chosen,
  onChange,
}: {
  name: FilterKey
  id: string
  label: string
  chosen: boolean
  onChange?: () => void
}) {
  const hydrated = useHydrated()
  const [pressed, setPressed] = useState(chosen)
  if (!hydrated)
    return (
      <label className={facetChip}>
        <input
          type="checkbox"
          name={name}
          value={id}
          defaultChecked={chosen}
          className="peer sr-only"
        />
        <CheckIcon
          aria-hidden="true"
          className="hidden size-4 peer-checked:block"
          strokeWidth={3}
        />
        {label}
      </label>
    )
  return (
    <>
      <Toggle
        variant="chip"
        size="sm"
        pressed={pressed}
        onPressedChange={(on) => {
          setPressed(on)
          onChange?.()
        }}
      >
        {pressed ? <CheckIcon aria-hidden="true" strokeWidth={3} /> : null}
        {label}
      </Toggle>
      {pressed ? <input type="hidden" name={name} value={id} /> : null}
    </>
  )
}

/** One group's chips in a fieldset; `legend` is visible in the sheet and read out under a desktop disclosure. */
export function FacetGroup({
  facets,
  query,
  name,
  legendClassName,
  reset = false,
  onChange,
}: {
  facets: FacetOptions
  query: DiscoveryQuery
  name: FilterKey
  legendClassName: string
  reset?: boolean
  onChange?: () => void
}) {
  return (
    <fieldset className="grid gap-3">
      <legend className={legendClassName}>{m[name]}</legend>
      <div className="flex flex-wrap gap-2">
        {chipsFor(facets, query, name).map((o) => (
          <Chip
            key={o.id}
            name={name}
            id={o.id}
            label={o.label}
            chosen={!reset && Boolean(query[name]?.includes(o.id))}
            onChange={onChange}
          />
        ))}
      </div>
    </fieldset>
  )
}

export function InHouseSwitch({
  query,
  id,
  reset = false,
  onChange,
}: {
  query: DiscoveryQuery
  id: string
  reset?: boolean
  onChange?: () => void
}) {
  const hydrated = useHydrated()
  const [on, setOn] = useState(!reset && Boolean(query.inHouse))
  return (
    <div className="grid gap-1">
      {hydrated ? (
        <div className="inline-flex min-h-11 items-center gap-2.5">
          <Switch
            id={id}
            name="inHouse"
            value="1"
            checked={on}
            onCheckedChange={(checked) => {
              setOn(checked)
              onChange?.()
            }}
            aria-describedby={`${id}-help`}
          />
          <label htmlFor={id} className="cursor-pointer text-(length:--fs-control-sm) font-medium">
            {m.inHouse}
          </label>
        </div>
      ) : (
        <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-(length:--fs-control-sm) font-medium">
          <input
            type="checkbox"
            role="switch"
            name="inHouse"
            value="1"
            defaultChecked={on}
            aria-describedby={`${id}-help`}
            className="sr-only"
          />
          <span aria-hidden="true" className="switch-track" />
          {m.inHouse}
        </label>
      )}
      <p id={`${id}-help`} className="t-caption max-w-reading">
        {m.inHouseHelp}
      </p>
    </div>
  )
}

/** COPY §5 "AND/OR hint": "Any selected process · all selected groups must match". */
export function FilterHint({ className }: { className?: string }) {
  const [before, rest] = around(m.hint, "process")
  const [middle, after] = around(rest, "all")
  return (
    <p className={className}>
      {before}
      <b>{m.hintProcess}</b>
      {middle}
      <b>{m.hintAll}</b>
      {after}
    </p>
  )
}
