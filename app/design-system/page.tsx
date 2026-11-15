import { InfoIcon, SearchIcon, SlidersHorizontalIcon } from "lucide-react"
import type { Metadata } from "next"
import { notFound } from "next/navigation"

import { CommandDemo } from "@/components/design-system/command-demo"
import { SegmentedDemo } from "@/components/design-system/segmented-demo"
import { DisabledDemo } from "@/components/design-system/disabled-demo"
import { ToastDemo } from "@/components/design-system/toast-demo"
import { SiteHeader } from "@/components/brand/site-chrome"
import { designSystemServed } from "@/lib/demo-mode"
import { messages } from "@/lib/messages"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Checkbox } from "@/components/ui/checkbox"
import { checkboxLabel } from "@/lib/field-control"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Toggle } from "@/components/ui/toggle"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

export const metadata: Metadata = {
  title: "Design system check",
  robots: { index: false, follow: false },
}

/*
 * Stack check, not a feature (ADR-0006). A Server Component: the shadcn/ui parts below are client modules only where Radix
 * needs interaction. Strings are quoted from COPY.md and COMPONENT-STATES.md where they exist; every other string is demo text
 * (the page says so). No shop data and no product claims.
 */

// DESIGN-TOKENS §1: token, utility class, rule.
const swatches = [
  ["--paper", "bg-paper", "Page backdrop"],
  ["--panel", "bg-panel", "Cards, sheets, inputs"],
  ["--panel-2", "bg-panel-2", "Selected tint, always with a rule"],
  ["--ink", "bg-ink", "Text, unselected markers, rules"],
  ["--muted", "bg-muted-foreground", "Secondary text"],
  ["--line", "bg-line", "Decorative hairlines only"],
  ["--vermillion", "bg-vermillion", "Graphics, display text ≥ 24px"],
  ["--vermillion-ink", "bg-vermillion-ink", "Accent for text-sized uses"],
  ["--cobalt", "bg-cobalt", "Links, location accents"],
  ["--sage", "bg-sage", "Applied-filter pills, calm bands"],
  ["--focus", "bg-focus", "Focus ring"],
  ["--error", "bg-error", "Errors only"],
] as const

// COPY.md §6: provision and evidence labels with their canonical meanings.
const labels = [
  ["In-house", "Provision", "in", "Production happens at this shop, as reported."],
  ["Outsourced", "Provision", "out", "The shop arranges this through a partner."],
  ["Not confirmed", "Provision", "unknown", "No source says who does this work."],
  [
    "Editor checked",
    "Evidence",
    null,
    "An editor reviewed documented evidence for this capability on a date. Not a quality guarantee.",
  ],
  [
    "Owner reported",
    "Evidence",
    null,
    "The shop's representative reported this. Not independently checked.",
  ],
  ["Imported", "Evidence", null, "Recorded by a data source. Not checked by us."],
] as const

const provisionMark = {
  in: "bg-current",
  out: "border-(length:--bw-control) border-current",
  unknown: "border-(length:--bw-control) border-dashed border-current",
} as const

// Sample navigation for the chrome preview: routes that exist today, and the owner button pointing back here.
const PREVIEW_NAV = [
  { href: "/", label: "Print Shop Atlas" },
  { href: "/shops/demo-print-house-01", label: "Demo Print House 01" },
  { href: "/design-system", label: "Design system" },
]
const PREVIEW_CTA = { href: "/design-system#chrome-title", label: messages.nav.owners }

function Section({
  id,
  index,
  title,
  children,
}: {
  id: string
  index: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section aria-labelledby={`${id}-title`} className="section-head mt-16">
      <p className="t-label text-muted-foreground">
        {index} · {id}
      </p>
      <h2 id={`${id}-title`} className="t-h2 mt-3">
        {title}
      </h2>
      <div className="mt-8">{children}</div>
    </section>
  )
}

function Specimen({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 border-b border-line py-6 md:grid-cols-[180px_1fr] md:gap-8">
      <p className="t-label text-muted-foreground">{label}</p>
      <div>{children}</div>
    </div>
  )
}

function Field({ children }: { children: React.ReactNode }) {
  return <div className="grid content-start gap-1.5">{children}</div>
}

export default function DesignSystemPage() {
  if (!designSystemServed(process.env.NEXT_PUBLIC_SITE_URL)) notFound()
  return (
    <main id="main" className="page-container flex-1 py-12 md:py-20">
      <p className="t-label text-muted-foreground">Stack check · not part of the product</p>
      <h1 className="t-h1 mt-4">Design system check</h1>
      <p className="t-lede mt-6 max-w-reading">
        Real shadcn/ui components, styled only through the approved brand tokens. The colour scheme
        follows your system. Strings from the copy deck are quoted where they exist; every other
        string is demo text.
      </p>

      <Section id="type" index="01" title="Space Grotesk and IBM Plex">
        <Specimen label="Display · Space Grotesk 700">
          <p className="t-display">Find the right print shop, not just the nearest one.</p>
        </Specimen>
        <Specimen label="H1">
          <p className="t-h1">Great print starts with the right people.</p>
        </Specimen>
        <Specimen label="H2">
          <p className="t-h2">
            We&apos;re starting in Belgium. Help us map what we&apos;re missing.
          </p>
        </Specimen>
        <Specimen label="H3 · Space Grotesk 500">
          <p className="t-h3">Building the atlas, one shop at a time.</p>
        </Specimen>
        <Specimen label="Body · IBM Plex Sans 400">
          <p className="max-w-reading">
            Search by city, process or finishing. See who prints in-house, and go straight to the
            shop.
          </p>
        </Specimen>
        <Specimen label="Label · IBM Plex Mono 500">
          <p className="t-label">A field guide to print shops — starting in Belgium</p>
          <p className="t-num mt-2 font-mono text-(length:--fs-small)">
            PLATE 01 — GHENT · 51.05° N 3.72° E
          </p>
        </Specimen>
      </Section>

      <Section id="colour" index="02" title="Ivory, ink and vermilion">
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 lg:grid-cols-4">
          {swatches.map(([token, cls, rule]) => (
            <li key={token}>
              <div className={`${cls} h-16 rounded-md border border-line`} aria-hidden="true" />
              <p className="t-label mt-2">{token}</p>
              <p className="t-caption">{rule}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section id="buttons" index="03" title="Buttons">
        <div className="flex flex-wrap items-center gap-3">
          <Button>
            <SearchIcon aria-hidden="true" />
            Search the atlas
          </Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
          <Button variant="outline" size="icon" aria-label="Filters">
            <SlidersHorizontalIcon aria-hidden="true" />
          </Button>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button aria-busy="true">
            <span className="spinner" aria-hidden="true" />
            Searching…
          </Button>
          <span role="status" className="sr-only">
            Finding shops…
          </span>
          <Button size="sm" variant="secondary">
            Small
          </Button>
          <Button size="lg">Large</Button>
        </div>
        <div className="mt-6">
          <DisabledDemo />
        </div>
      </Section>

      <Section id="forms" index="04" title="Inputs, selects, textarea, checkbox, switch and chips">
        <div className="grid max-w-3xl gap-6 md:grid-cols-2">
          <Field>
            <Label htmlFor="ds-search">Search a city, print shop or specialty</Label>
            <Input id="ds-search" placeholder="Ghent, risograph, foil…" />
          </Field>
          <Field>
            <Label htmlFor="ds-sort">Sort</Label>
            <NativeSelect id="ds-sort" size="sm" defaultValue="relevance" className="w-full">
              <NativeSelectOption value="relevance">Relevance</NativeSelectOption>
              <NativeSelectOption value="distance">Distance</NativeSelectOption>
              <NativeSelectOption value="name">Name</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field>
            <Label htmlFor="ds-website">Website (optional)</Label>
            <Input
              id="ds-website"
              defaultValue="printshop"
              aria-invalid="true"
              aria-describedby="ds-website-error"
            />
            <p
              id="ds-website-error"
              className="font-medium text-(length:--fs-small) text-destructive"
            >
              Demo error: enter a web address that starts with https://
            </p>
          </Field>
          <Field>
            <Label htmlFor="ds-role">Your role at the business</Label>
            <Select defaultValue="owner">
              <SelectTrigger id="ds-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  <SelectItem value="owner">Owner</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="employee">Employee</SelectItem>
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <Label htmlFor="ds-disabled">Disabled field</Label>
            <Input
              id="ds-disabled"
              disabled
              defaultValue="Demo value"
              aria-describedby="ds-disabled-hint"
            />
            <p id="ds-disabled-hint" className="t-caption">
              Demo reason: available after sign-in.
            </p>
          </Field>
          <Field>
            <Label htmlFor="ds-notes">How can an editor identify this shop?</Label>
            <Textarea
              id="ds-notes"
              defaultValue="Demo text: near the station, risograph posters."
            />
          </Field>
          <Label className={checkboxLabel}>
            <Checkbox id="ds-notify" />
            Email me about this suggestion
          </Label>
          <Label className={checkboxLabel}>
            <Checkbox id="ds-notify-on" defaultChecked />
            Checked
          </Label>
          <div className="inline-flex min-h-11 items-center gap-2.5">
            <Switch id="ds-in-house" defaultChecked />
            <Label htmlFor="ds-in-house">In-house only</Label>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter chips">
            <Toggle variant="chip" size="chip">
              Digital
            </Toggle>
            <Toggle variant="chip" size="chip" defaultPressed>
              Offset
            </Toggle>
          </div>
        </div>
      </Section>

      <Section id="tabs" index="05" title="Segmented control and tabs">
        <div className="grid gap-10 md:grid-cols-2">
          <SegmentedDemo />
          <Tabs defaultValue="process">
            <TabsList aria-label="Capability group">
              <TabsTrigger value="process">Process</TabsTrigger>
              <TabsTrigger value="product">Product</TabsTrigger>
              <TabsTrigger value="finishing">Finishing</TabsTrigger>
            </TabsList>
            <TabsContent value="process">Demo panel: process capabilities.</TabsContent>
            <TabsContent value="product">Demo panel: product capabilities.</TabsContent>
            <TabsContent value="finishing">Demo panel: finishing capabilities.</TabsContent>
          </Tabs>
        </div>
      </Section>

      <Section id="overlays" index="06" title="Dialog, sheet, popover, tooltip and toast">
        <div className="flex flex-wrap items-center gap-3">
          <Dialog>
            <DialogTrigger asChild>
              <Button variant="secondary">Open dialog</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Dialog title</DialogTitle>
                <DialogDescription>
                  Focus is trapped here. Escape closes the dialog and returns focus to the button
                  that opened it.
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-1.5 px-[22px] pt-4">
                <Label htmlFor="ds-dialog-group">Capability group</Label>
                <Select defaultValue="process">
                  <SelectTrigger id="ds-dialog-group">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectItem value="process">Process</SelectItem>
                      <SelectItem value="product">Product</SelectItem>
                      <SelectItem value="finishing">Finishing</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </div>
              <DialogFooter>
                <DialogClose asChild>
                  <Button variant="secondary">Cancel</Button>
                </DialogClose>
                <DialogClose asChild>
                  <Button>Confirm</Button>
                </DialogClose>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="destructive">Open confirmation</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Suppress this listing?</AlertDialogTitle>
                <AlertDialogDescription>
                  A destructive change asks first. A click outside does not close it; Escape and
                  Cancel do.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction variant="destructive">Suppress listing</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="secondary">
                <SlidersHorizontalIcon aria-hidden="true" />
                Open filter sheet
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetHeader>
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>
                  Demo text: grouped options and a sticky footer, as on the phone filter sheet.
                </SheetDescription>
              </SheetHeader>
              <SheetFooter>
                <SheetClose asChild>
                  <Button variant="secondary">Reset</Button>
                </SheetClose>
                <SheetClose asChild>
                  <Button>Show shops</Button>
                </SheetClose>
              </SheetFooter>
            </SheetContent>
          </Sheet>

          <Popover>
            <PopoverTrigger asChild>
              <Button variant="secondary">Open popover</Button>
            </PopoverTrigger>
            <PopoverContent aria-labelledby="ds-popover-title">
              <PopoverHeader>
                <p className="t-label text-muted-foreground">Popover</p>
                <PopoverTitle id="ds-popover-title">Shown at city level</PopoverTitle>
              </PopoverHeader>
              <PopoverDescription>The exact address isn&apos;t public.</PopoverDescription>
            </PopoverContent>
          </Popover>

          <Tooltip>
            <TooltipTrigger asChild>
              <Button variant="outline" size="icon" aria-label="About the Owner reported label">
                <InfoIcon aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              The shop&apos;s representative reported this. Not independently checked.
            </TooltipContent>
          </Tooltip>
        </div>
        <div className="mt-4">
          <ToastDemo />
        </div>
      </Section>

      <Section id="command" index="06b" title="Search combobox">
        <CommandDemo />
      </Section>

      <Section id="table" index="07" title="Table">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Label</TableHead>
              <TableHead className="max-md:hidden">Kind</TableHead>
              <TableHead>Meaning</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {labels.map(([label, kind, mark, meaning]) => (
              <TableRow key={label}>
                <TableCell className="font-display text-(length:--fs-title-sm) font-medium">
                  <span className="inline-flex items-center gap-3">
                    {mark ? (
                      <span
                        aria-hidden="true"
                        className={`inline-block size-[11px] shrink-0 rounded-full ${provisionMark[mark]}`}
                      />
                    ) : null}
                    {label}
                  </span>
                  <span className="t-label block text-muted-foreground md:hidden">{kind}</span>
                </TableCell>
                <TableCell className="t-label text-muted-foreground max-md:hidden">
                  {kind}
                </TableCell>
                <TableCell className="text-muted-foreground">{meaning}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <h3 className="t-h3 mt-10">Badges</h3>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Badge>Published</Badge>
          <Badge variant="outline">Pending</Badge>
          <Badge variant="sage">Suppressed · Hidden from public</Badge>
          <Badge variant="muted">Archived</Badge>
          <Badge variant="destructive">Rejected</Badge>
        </div>
      </Section>

      <Section id="chrome" index="08" title="Site chrome">
        <p className="max-w-reading text-muted-foreground">
          The header with sample links to routes that exist, so the navigation, the current-route
          underline and the phone menu can be checked. The live header shows a link only once its
          route exists (ticket 04).
        </p>
        <div data-testid="chrome-preview" className="mt-6 border border-line">
          <SiteHeader items={PREVIEW_NAV} cta={PREVIEW_CTA} label="Preview navigation" />
        </div>
        <Specimen label="Breadcrumb">
          <Breadcrumb aria-label="Breadcrumb preview">
            <BreadcrumbList>
              <BreadcrumbItem>
                <BreadcrumbLink href="/explore">Explore</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink href="/explore?place=ghent">Ghent</BreadcrumbLink>
              </BreadcrumbItem>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbPage>Demo Print House 01</BreadcrumbPage>
              </BreadcrumbItem>
            </BreadcrumbList>
          </Breadcrumb>
        </Specimen>
      </Section>
    </main>
  )
}
