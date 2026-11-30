import { InfoIcon } from "lucide-react"
import Link from "next/link"

import { ProvisionMark } from "@/components/shop/provision-mark"
import { Button } from "@/components/ui/button"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format, messages } from "@/lib/messages"
import {
  evidenceKind,
  evidenceLabel,
  evidenceTooltip,
  provisionLabel,
  provisionTooltip,
  type Provision,
} from "@/lib/shops/capability-labels"
import type { ShopCapability } from "@/lib/shops/profile"

/*
 * The capability sheet (ticket 09, COMPONENT-STATES §4, spec §6): Capability · Group · Provision mark and word ·
 * Evidence label and date, with the §6 meaning one focusable button away (Esc closes it), and the provision legend.
 * Stacked rows on phones (`cap-stack`). Labels are exactly spec §6: never a bare "verified" or a tick. A process or
 * finishing links to its capability page (ticket 41).
 */
const m = messages.profile

/**
 * The §6 explanation of a label, behind a focusable button. A popover with the evidence tooltip's ink fill (docs/02
 * component map), not a tooltip: it opens on tap as well as on click and Enter, so phones get the same words; Esc
 * closes it and returns focus to the button (D-042).
 */
function LabelNote({
  label,
  capability,
  text,
}: {
  label: string
  capability: string
  text: string
}) {
  const name = format(m.aboutLabel, { label, capability })
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={name}>
          <InfoIcon aria-hidden="true" className="size-4" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={name}
        className="w-fit max-w-[260px] rounded-md border-ink bg-ink px-3 py-2.5 text-(length:--fs-caption) leading-[1.45] text-paper"
      >
        {text}
      </PopoverContent>
    </Popover>
  )
}

const PROVISIONS: Provision[] = ["in_house", "outsourced", "unknown"]

export function CapabilitySheet({
  shop,
  capabilities,
}: {
  shop: string
  capabilities: ShopCapability[]
}) {
  return (
    <>
      <Table role="table" className="mt-6 cap-stack">
        <TableCaption className="sr-only">{format(m.sheetCaption, { shop })}</TableCaption>
        <TableHeader role="rowgroup">
          <TableRow role="row">
            <TableHead role="columnheader" scope="col">
              {m.colCapability}
            </TableHead>
            <TableHead role="columnheader" scope="col">
              {m.colGroup}
            </TableHead>
            <TableHead role="columnheader" scope="col">
              {m.colProvision}
            </TableHead>
            <TableHead role="columnheader" scope="col">
              {m.colEvidence}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody role="rowgroup">
          {capabilities.map((c) => (
            <TableRow role="row" key={c.id}>
              <TableCell
                role="cell"
                className="font-display text-(length:--fs-title-sm) font-medium"
              >
                {c.kind === "product" ? (
                  c.label
                ) : (
                  <Link href={`/capabilities/${c.id}`}>{c.label}</Link>
                )}
              </TableCell>
              <TableCell role="cell" className="text-muted-foreground">
                {m.kinds[c.kind]}
              </TableCell>
              <TableCell role="cell">
                <span className="inline-flex items-center gap-2">
                  <ProvisionMark provision={c.provision} />
                  {provisionLabel(c.provision)}
                </span>
              </TableCell>
              <TableCell role="cell" className="whitespace-normal">
                <span className="inline-flex flex-wrap items-center gap-x-1">
                  <span className="t-label text-muted-foreground">{evidenceLabel(c)}</span>
                  <LabelNote
                    label={evidenceKind(c)}
                    capability={c.label}
                    text={evidenceTooltip(c)}
                  />
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <dl className="mt-4 flex flex-wrap gap-x-6 gap-y-1 text-(length:--fs-small)">
        {PROVISIONS.map((p) => (
          <div key={p}>
            <dt className="inline font-semibold">{provisionLabel(p)}</dt>{" "}
            <dd className="inline text-muted-foreground">: {provisionTooltip(p)}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}
