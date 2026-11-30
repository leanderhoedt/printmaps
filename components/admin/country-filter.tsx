import Link from "next/link"

import { Button } from "@/components/ui/button"
import type { CountryOption } from "@/lib/country-filter"
import { format, messages } from "@/lib/messages"

const m = messages.admin.countryFilter

/*
 * Geo-expansion ticket 08 (ADR-0012 §10): editors work one country at a time. Links, so the filter is URL state and
 * works without JavaScript; the current one is marked. Nothing is drawn while no record has a country.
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
              <Button asChild size="sm" variant={current ? "default" : "outline"}>
                <Link
                  href={code ? `${path}?country=${code}` : path}
                  aria-current={current ? "page" : undefined}
                >
                  {format(m.option, { name, n: count })}
                </Link>
              </Button>
            </li>
          )
        })}
      </ul>
      <p className="mt-2 t-caption">{note}</p>
    </nav>
  )
}
