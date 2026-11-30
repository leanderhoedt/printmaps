import { CheckIcon } from "lucide-react"
import Link from "next/link"

import { keepCountry, type CountryOption } from "@/lib/country-filter"
import { chipLink } from "@/lib/field-control"
import { format, messages } from "@/lib/messages"

const m = messages.admin.countryFilter

/*
 * Geo-expansion ticket 08 (ADR-0012 §10): editors work one country at a time. Filter chips as links, so the filter is
 * URL state and works without JavaScript; the current one is on, with a tick (COMPONENT-STATES §2). Nothing is drawn
 * while no record has a country.
 */
export function CountryFilter({
  path,
  view,
  note,
}: {
  path: string
  view: { selected: string | null; total: number; options: CountryOption[] }
  /** What the counts count. */
  note: string
}) {
  if (!view.options.length) return null
  const items = [{ code: null, name: m.all, count: view.total }, ...view.options]
  return (
    <nav aria-label={m.label} className="mt-6">
      <ul className="flex flex-wrap gap-2">
        {items.map(({ code, name, count }) => {
          const current = code === view.selected
          return (
            <li key={code ?? "all"}>
              <Link
                href={keepCountry(path, code)}
                aria-current={current ? "page" : undefined}
                className={chipLink}
              >
                {current ? (
                  <CheckIcon aria-hidden="true" className="size-4" strokeWidth={3} />
                ) : null}
                {format(m.option, { name, n: count })}
              </Link>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 t-caption">{note}</p>
    </nav>
  )
}
