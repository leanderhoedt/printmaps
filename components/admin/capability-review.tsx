import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { CapabilityProposal, StaffCapability } from "@/lib/capability-updates"
import { isClientType } from "@/lib/discovery/query"
import { safeExternalUrl } from "@/lib/external-link"
import { format, messages } from "@/lib/messages"
import { evidenceKind, formatDate, provisionLabel } from "@/lib/shops/capability-labels"
import { cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * Ticket 51 (FR-026, FR-029, FR-015; docs/05 "downgrade when evidence is withdrawn"; D-016): an editor's view of a
 * listing's capabilities. Each shows its provision and the evidence its label rests on; a check against documented
 * evidence (a public link, kept for editors) makes it "Editor checked", and withdrawing the check puts it back as it
 * was. Owners' updates wait here: approving publishes each change as "Owner reported", dated when the owner sent it.
 */
const m = messages.admin.listings

/** "Owner reported · 10 Oct 2026": a client type's whole line, and the evidence half of a capability's. */
const evidenceLine = (c: StaffCapability) =>
  format(m.evidenceLine, {
    evidence: evidenceKind({ ...c, sourceName: null }),
    date: formatDate(c.confirmedAt),
  })

function Reason({ id }: { id: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{m.reasonLabel}</Label>
      <Textarea id={id} name="reason" required minLength={3} maxLength={500} rows={2} />
    </div>
  )
}

export function CapabilityReview({
  shop,
  capabilities,
  proposals,
  labels,
  action,
}: {
  shop: string
  capabilities: StaffCapability[]
  proposals: CapabilityProposal[]
  /** Every term's label by id, for the changes an owner proposes. */
  labels: Map<string, string>
  action: (form: FormData) => Promise<void>
}) {
  const held = new Map(capabilities.map((c) => [c.termId, c]))
  return (
    <section aria-labelledby="capabilities-title" className={cn(panel, "p-6")}>
      <h2 id="capabilities-title" className="t-h3">
        {m.capabilitiesTitle}
      </h2>
      <p className="mt-2 text-(length:--fs-small)">{m.capabilitiesHelp}</p>

      {proposals.map((proposal) => (
        <div key={proposal.id} className="mt-6 grid gap-4 border-t border-line pt-6">
          <h3 className={cardTitle}>
            {format(m.proposalTitle, { date: formatDate(proposal.createdAt) })}
          </h3>
          <p className="text-(length:--fs-small)">{m.proposalHelp}</p>
          <ul className="grid gap-1">
            {Object.entries(proposal.changes).map(([term, to]) => {
              const from = held.get(term)
              return (
                <li key={term} className="break-words">
                  {format(m.proposalChange, {
                    term: labels.get(term) ?? term,
                    from: from ? provisionLabel(from.provision) : m.notListed,
                    to: to ? provisionLabel(to) : m.notOffered,
                  })}
                </li>
              )
            })}
          </ul>
          <form action={action} className="grid gap-4">
            <input type="hidden" name="kind" value="decide" />
            <input type="hidden" name="shop" value={shop} />
            <input type="hidden" name="proposal" value={proposal.id} />
            <Reason id={`proposal-${proposal.id}-reason`} />
            <div className="flex flex-wrap gap-3">
              <Button type="submit" name="decision" value="approved">
                {m.approve}
              </Button>
              <Button type="submit" name="decision" value="rejected" variant="secondary">
                {m.reject}
              </Button>
            </div>
          </form>
        </div>
      ))}

      {capabilities.length ? (
        <ul className="mt-6 grid gap-6">
          {capabilities.map((c) => (
            <li key={c.termId} className="border-t border-line pt-6">
              {/* The term names its controls: every capability has the same ones. */}
              <fieldset className="grid gap-3">
                <legend className="font-semibold break-words">
                  {c.label}
                  {c.active ? null : (
                    <span className="t-caption ml-2 font-normal">{m.capabilityInactive}</span>
                  )}
                </legend>
                <p className="text-(length:--fs-small)">
                  {/* A client type (ticket 62) is who the shop works for: it has no provision to show. */}
                  {isClientType(c)
                    ? evidenceLine(c)
                    : format(m.capabilityLine, {
                        provision: provisionLabel(c.provision),
                        evidence: evidenceLine(c),
                      })}
                </p>
                {c.evidenceLevel === "editor_verified" ? (
                  <>
                    {c.check ? (
                      <p className="text-(length:--fs-small) break-words">
                        {m.checkedAgainst}{" "}
                        {safeExternalUrl(c.check.url) ? (
                          <a
                            href={safeExternalUrl(c.check.url)!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={cn("text-link", underlineLink)}
                          >
                            {c.check.url}
                          </a>
                        ) : (
                          c.check.url
                        )}
                        {c.check.note ? ` · ${c.check.note}` : null}
                      </p>
                    ) : null}
                    <form action={action} className="grid gap-4">
                      <input type="hidden" name="kind" value="withdraw" />
                      <input type="hidden" name="shop" value={shop} />
                      <input type="hidden" name="term" value={c.termId} />
                      <Reason id={`withdraw-${c.termId}-reason`} />
                      <Button type="submit" variant="secondary" className="justify-self-start">
                        {m.withdrawCheck}
                      </Button>
                    </form>
                  </>
                ) : (
                  <form action={action} className="grid gap-4">
                    <input type="hidden" name="kind" value="check" />
                    <input type="hidden" name="seen" value={c.provision} />
                    <input type="hidden" name="shop" value={shop} />
                    <input type="hidden" name="term" value={c.termId} />
                    <div className="grid gap-2">
                      <Label htmlFor={`check-${c.termId}-evidence`}>{m.evidenceLabel}</Label>
                      <Input
                        id={`check-${c.termId}-evidence`}
                        name="evidence"
                        type="url"
                        required
                        maxLength={2048}
                        aria-describedby={`check-${c.termId}-help`}
                      />
                      <p id={`check-${c.termId}-help`} className="t-caption">
                        {m.evidenceHelp}
                      </p>
                    </div>
                    <div className="grid gap-2">
                      <Label htmlFor={`check-${c.termId}-note`}>{m.noteLabel}</Label>
                      <Input id={`check-${c.termId}-note`} name="note" maxLength={500} />
                    </div>
                    <Button type="submit" variant="secondary" className="justify-self-start">
                      {m.checkCapability}
                    </Button>
                  </form>
                )}
              </fieldset>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-muted-foreground">{m.capabilitiesEmpty}</p>
      )}
    </section>
  )
}
