import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"

import { ClaimAside } from "@/components/claim/claim-aside"
import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { accountSession } from "@/lib/auth/server"
import { websiteHost } from "@/lib/claims"
import { ENUMS } from "@/lib/db/types"
import { checkboxLabel } from "@/lib/field-control"
import { format, messages } from "@/lib/messages"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { getPublishedShop } from "@/lib/shops/profile"
import { panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { submitClaim } from "../actions"

// Ticket 33 (FR-025, FR-024; COPY §8; the approved D-025 claim design): the evidence step. Signed in, the claimant
// gives their role and the signals they can offer. "Email at the shop's website domain" is offered only when the
// account's address is at the website's host, and the callback only when a public number is on record; the database
// checks both again. A document upload is ticket 53. The claim-updates consent is required, the news one unticked.
const m = messages.claim

export const instant = false

export const metadata: Metadata = { title: m.evidenceStep, robots: NOT_FOR_INDEX }

const FIELD_ERRORS = { role: "role", updates: "updates", notes: "notes" } as const

function Option({
  name,
  title,
  help,
  disabled = false,
}: {
  name: string
  title: string
  help: string
  disabled?: boolean
}) {
  return (
    <Label
      className={cn(
        panel,
        "flex items-start gap-3 p-4 font-normal has-data-[state=checked]:border-ink",
        disabled && "border-dashed text-muted-foreground",
      )}
    >
      <Checkbox
        name={name}
        disabled={disabled}
        aria-describedby={`${name}-help`}
        className="mt-0.5"
      />
      <span className="grid gap-1">
        <span className="font-semibold">{title}</span>
        <span id={`${name}-help`} className="text-(length:--fs-small) text-muted-foreground">
          {help}
        </span>
      </span>
    </Label>
  )
}

export default async function ClaimEvidencePage({
  params,
  searchParams,
}: PageProps<"/shops/[slug]/claim/evidence">) {
  const { slug } = await params
  const shop = await getPublishedShop(slug)
  if (!shop || shop.claimStatus !== "unclaimed") notFound()
  const account = await accountSession()
  if (!account) redirect(`/login?next=${encodeURIComponent(`/shops/${slug}/claim/evidence`)}`)
  const query = await searchParams
  const error =
    typeof query.error === "string" && Object.hasOwn(m.errors, query.error)
      ? (query.error as keyof typeof m.errors)
      : null
  const field = error && Object.hasOwn(FIELD_ERRORS, error) ? error : null
  const host = websiteHost(shop.website)
  const atHost = host !== null && account.email.split("@")[1]?.toLowerCase() === host
  const phone = shop.publicPhone !== null

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:gap-16">
        <div className="max-w-reading">
          <p className="t-label text-muted-foreground">{m.evidenceStep}</p>
          <h1 className="t-h1 mt-4 break-words">{format(m.evidenceTitle, { shop: shop.name })}</h1>
          <p className="t-lede mt-4">{m.evidenceLede}</p>
          <form action={submitClaim} className="mt-8 grid gap-6">
            <input type="hidden" name="shop" value={shop.id} />
            <input type="hidden" name="slug" value={shop.slug} />
            {error ? (
              <AlertBanner title={field ? m.problems : undefined}>
                {field ? (
                  <a href={`#${field}`} className={cn("block", underlineLink)}>
                    {m.errors[error]}
                  </a>
                ) : (
                  m.errors[error]
                )}
              </AlertBanner>
            ) : null}
            <div className="grid gap-2">
              <Label htmlFor="role">{m.roleLabel}</Label>
              <NativeSelect
                id="role"
                name="role"
                required
                defaultValue=""
                aria-invalid={field === "role" || undefined}
                aria-describedby={field === "role" ? "role-error" : undefined}
              >
                <NativeSelectOption value="" disabled>
                  {m.roleChoose}
                </NativeSelectOption>
                {ENUMS.claim_role.map((role) => (
                  <NativeSelectOption key={role} value={role}>
                    {m.roles[role]}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {field === "role" ? (
                <p
                  id="role-error"
                  className="text-(length:--fs-small) font-medium text-destructive"
                >
                  {m.errors.role}
                </p>
              ) : null}
            </div>
            <fieldset className="grid gap-3">
              <legend className="mb-3 font-medium">{m.evidenceLegend}</legend>
              <div className="grid gap-3 md:grid-cols-2">
                <Option
                  name="domainEmail"
                  title={m.domainEmail}
                  disabled={!atHost}
                  help={
                    host === null
                      ? m.domainEmailNoWebsite
                      : format(atHost ? m.domainEmailHelp : m.domainEmailOther, { domain: host })
                  }
                />
                <Option
                  name="callback"
                  title={m.callback}
                  disabled={!phone}
                  help={phone ? m.callbackHelp : m.callbackNone}
                />
                <Option name="other" title={m.other} help={m.otherHelp} />
              </div>
            </fieldset>
            <div className="grid gap-2">
              <Label htmlFor="notes">
                {m.notesLabel}{" "}
                <span className="font-normal text-muted-foreground">{m.optional}</span>
              </Label>
              <Textarea
                id="notes"
                name="notes"
                maxLength={600}
                rows={4}
                aria-invalid={field === "notes" || undefined}
              />
            </div>
            <div className={cn(panel, "grid gap-3 p-5")}>
              <div className="grid gap-1">
                <Label className={checkboxLabel}>
                  <Checkbox
                    id="updates"
                    name="updates"
                    required
                    aria-invalid={field === "updates" || undefined}
                    aria-describedby="updates-help"
                  />
                  {m.updates}
                </Label>
                <p id="updates-help" className="text-(length:--fs-small) text-muted-foreground">
                  {m.updatesHelp}
                </p>
              </div>
              <div className="grid gap-1">
                <Label className={checkboxLabel}>
                  <Checkbox id="news" name="news" aria-describedby="news-help" />
                  {m.news}
                </Label>
                <p id="news-help" className="text-(length:--fs-small) text-muted-foreground">
                  {m.newsHelp}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button type="submit">{m.submit}</Button>
              <Link href={`/shops/${shop.slug}/claim`} className={cn("font-medium", underlineLink)}>
                {m.back}
              </Link>
            </div>
          </form>
        </div>
        <ClaimAside shop={shop} />
      </div>
    </main>
  )
}
