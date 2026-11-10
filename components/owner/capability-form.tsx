import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import type { CapabilityChanges, HeldCapability } from "@/lib/capability-updates"
import { FACETS, type FacetOptions } from "@/lib/discovery/query"
import { format, messages } from "@/lib/messages"
import { evidenceKind, formatDate } from "@/lib/shops/capability-labels"
import { band, cardTitle, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * Ticket 51 (FR-026, D-016): what an owner says the listing makes, one choice per
 * active process, product and finishing (a group's terms one by one: an owner reports what they do, not a category),
 * with what the profile shows now. The owner never chooses an evidence level; an editor's approval makes it "Owner
 * reported". A waiting update sets the choices, so sending again replaces it.
 */
const m = messages.owner
const CHOICES = ["in_house", "outsourced", "unknown"] as const

export function CapabilityForm({
  shop,
  facets,
  held,
  pending,
  action,
}: {
  shop: string
  facets: FacetOptions
  held: HeldCapability[]
  pending: { changes: CapabilityChanges; createdAt: string } | undefined
  action: (form: FormData) => Promise<void>
}) {
  const now = new Map(held.map((c) => [c.termId, c]))
  return (
    <section aria-labelledby="capabilities-title" className={cn(panel, "grid gap-4 p-6")}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="capabilities-title" className={cardTitle}>
          {m.capabilitiesTitle}
        </h2>
        <span className="t-label text-muted-foreground">{m.reviewNote}</span>
      </div>
      <p className="text-(length:--fs-small)">{m.capabilitiesHelp}</p>
      {pending ? (
        <p className={band}>
          {format(m.capabilitiesPending, { date: formatDate(pending.createdAt) })}
        </p>
      ) : null}
      <form action={action} className="grid gap-6">
        <input type="hidden" name="shop" value={shop} />
        {FACETS.map((facet) => {
          const terms = facets[facet].flatMap((o) => o.members)
          return terms.length ? (
            <fieldset key={facet} className="grid gap-4">
              <legend className="t-label text-muted-foreground">
                {messages.explore.filters[facet]}
              </legend>
              {terms.map((term) => {
                const current = now.get(term.id)
                const wanted =
                  pending && term.id in pending.changes
                    ? pending.changes[term.id]
                    : (current?.provision ?? null)
                return (
                  <div key={term.id} className="grid gap-2">
                    <Label htmlFor={`term-${term.id}`}>{term.label}</Label>
                    <NativeSelect
                      id={`term-${term.id}`}
                      name={`term:${term.id}`}
                      defaultValue={wanted ?? ""}
                      aria-describedby={`term-${term.id}-now`}
                    >
                      <NativeSelectOption value="">{m.capabilityChoices.none}</NativeSelectOption>
                      {CHOICES.map((choice) => (
                        <NativeSelectOption key={choice} value={choice}>
                          {m.capabilityChoices[choice]}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                    <p id={`term-${term.id}-now`} className="t-caption">
                      {current
                        ? format(m.capabilityNow, {
                            provision: m.capabilityChoices[current.provision],
                            evidence: `${evidenceKind({ ...current, sourceName: null })} · ${formatDate(current.confirmedAt)}`,
                          })
                        : m.capabilityNotListed}
                    </p>
                  </div>
                )
              })}
            </fieldset>
          ) : null
        })}
        <Button type="submit" className="justify-self-start">
          {m.capabilitiesSend}
        </Button>
      </form>
    </section>
  )
}
