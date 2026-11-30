import { CheckIcon } from "lucide-react"
import type { Metadata } from "next"
import Link from "next/link"

import { AlertBanner } from "@/components/brand/alert-banner"
import { CapabilityForm } from "@/components/owner/capability-form"
import { PreptaPanel } from "@/components/owner/prepta-panel"
import { ConfirmSubmit } from "@/components/forms/confirm-submit"
import { ProposalForm } from "@/components/owner/proposal-form"
import { ShareButtons } from "@/components/shop/share-buttons"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { accountSession } from "@/lib/auth/server"
import { ownerCapabilities, ownerCapabilityProposal } from "@/lib/capability-updates"
import { appDb } from "@/lib/db/pool"
import { getFacetOptions } from "@/lib/discovery/facets"
import { fieldError } from "@/lib/field-control"
import { format, messages } from "@/lib/messages"
import { CONTACT_FIELDS, requireOwnerShop, type OwnerField, type OwnerShop } from "@/lib/owners"
import { preptaPanel } from "@/lib/prepta"
import { ownerPanelClaim } from "@/lib/prepta-panel"
import { NOT_FOR_INDEX } from "@/lib/seo"
import { formatDate } from "@/lib/shops/capability-labels"
import { phoneDisplay } from "@/lib/shops/phone"
import { siteUrl } from "@/lib/site-url"
import { backLink, band, cardTitle, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import { confirm, proposeCapabilitiesAction, requestRemovalAction, unclaim } from "./actions"

// Ticket 48 (FR-026, FR-027; docs/05 owner reconfirmation; spec §8 scenarios 5 and 6): one listing an owner manages.
// Each field shows what visitors see now and any proposal waiting for an editor, and says it is reviewed before it is
// published; "Confirm details are current" dates the last owner update; the profile link can be copied without any
// PREPTA sign-up. The Proxy answers 403 for an account that does not manage the listing.
const m = messages.owner

export const instant = false

export const metadata: Metadata = { title: m.title, robots: NOT_FOR_INDEX }

const FIELDS: { field: OwnerField; type?: "url" | "email" | "tel"; multiline?: true }[] = [
  { field: "description", multiline: true },
  { field: "website", type: "url" },
  { field: "public_email", type: "email" },
  { field: "public_phone", type: "tel" },
]

/** A value as the profile shows it: a phone number in international format (geo-expansion ticket 06). */
const asShown = (shop: OwnerShop, field: OwnerField, value: string) =>
  field === "public_phone" ? (phoneDisplay(value, shop.country)?.text ?? value) : value

/** What the profile shows for a field now: a contact detail on file without permission is "not shown publicly". */
function shown(shop: OwnerShop, field: OwnerField) {
  const value = {
    description: shop.description,
    website: shop.website,
    public_email: shop.publicEmail,
    public_phone: shop.publicPhone,
  }[field]
  return value
    ? asShown(shop, field, value)
    : shop.contactHeld.includes(field)
      ? m.notPublic
      : m.notProvided
}

export default async function OwnerShopPage({
  params,
  searchParams,
}: PageProps<"/dashboard/shops/[id]">) {
  const id = (await params).id
  const shop = await requireOwnerShop(id, `/dashboard/shops/${id}`)
  // Ticket 51: what the listing says it makes, and an update waiting for an editor.
  const session = (await accountSession())!
  const owner = { userId: session.id, sessionToken: session.sessionToken }
  const [held, pending, facets] = await Promise.all([
    ownerCapabilities(appDb(), owner, shop.id),
    ownerCapabilityProposal(appDb(), owner, shop.id),
    getFacetOptions(),
  ])
  const query = await searchParams
  const confirmed = query.done === "confirmed"
  const removalSent = query.done === "removalRequested"
  const removalError = query.error === "removal"
  const capabilitiesDone =
    query.done === "capabilitiesSent" || query.done === "capabilitiesUnchanged" ? query.done : null
  const profile = new URL(`/shops/${shop.slug}`, siteUrl()).href
  const published = shop.listingStatus === "published"
  // Ticket 56: only with PREPTA's verified URL and the owner's approved claim (D-008, FR-031).
  const prepta = preptaPanel(process.env.NEXT_PUBLIC_PREPTA_URL, await ownerPanelClaim())

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/dashboard" className={backLink}>
        {m.back}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{shop.name}</h1>
      <p className="t-lede mt-4 max-w-reading">{m.shopLede}</p>
      {confirmed || removalSent || capabilitiesDone ? (
        <p role="status" className={cn(band, "mt-6 max-w-reading")}>
          {confirmed ? m.confirmed : removalSent ? m.removalSent : m[capabilitiesDone!]}
        </p>
      ) : null}

      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div className="grid content-start gap-6">
          {FIELDS.map(({ field, type, multiline }) => (
            <section
              key={field}
              aria-labelledby={`${field}-title`}
              className={cn(panel, "grid gap-4 p-6")}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h2 id={`${field}-title`} className={cardTitle}>
                  {m.fields[field]}
                </h2>
                <span className="t-label text-muted-foreground">{m.reviewNote}</span>
              </div>
              <dl className="grid gap-1">
                <dt className="t-label text-muted-foreground">{m.current}</dt>
                <dd className="break-words whitespace-pre-line">{shown(shop, field)}</dd>
              </dl>
              {CONTACT_FIELDS.includes(field) && shop.contactHeld.length ? (
                <p className="text-(length:--fs-small)">{m.contactNote}</p>
              ) : null}
              {shop.pending[field] ? (
                <p className={cn(band, "break-words whitespace-pre-line")}>
                  {format(m.pending, { value: asShown(shop, field, shop.pending[field]) })}
                </p>
              ) : null}
              <ProposalForm shop={shop.id} field={field} type={type} multiline={multiline} />
            </section>
          ))}
          {query.error === "capabilities" ? (
            <AlertBanner>{m.errors.capabilities}</AlertBanner>
          ) : null}
          {held ? (
            <CapabilityForm
              shop={shop.id}
              facets={facets}
              held={held}
              pending={pending ?? undefined}
              action={proposeCapabilitiesAction}
            />
          ) : null}
        </div>

        <aside className="grid content-start gap-6">
          <section aria-labelledby="confirm-title" className={cn(panel, "grid gap-3 p-6")}>
            <h2 id="confirm-title" className={cardTitle}>
              {m.confirmTitle}
            </h2>
            <p>{m.confirmBody}</p>
            <p className="text-(length:--fs-small) text-muted-foreground">
              {format(m.lastConfirmed, {
                date: shop.ownerConfirmedAt ? formatDate(shop.ownerConfirmedAt) : m.notYet,
              })}
              <br />
              {format(m.lastUpdate, {
                date: shop.lastOwnerUpdateAt ? formatDate(shop.lastOwnerUpdateAt) : m.notYet,
              })}
            </p>
            <form action={confirm}>
              <input type="hidden" name="shop" value={shop.id} />
              <Button type="submit">
                <CheckIcon aria-hidden="true" />
                {m.confirm}
              </Button>
            </form>
          </section>
          {published ? (
            <section aria-labelledby="link-title" className={cn(panel, "grid gap-3 p-6")}>
              <h2 id="link-title" className={cardTitle}>
                {m.linkTitle}
              </h2>
              <p>{m.linkBody}</p>
              <p className="text-(length:--fs-small) break-all text-muted-foreground">{profile}</p>
              <ShareButtons title={shop.name} text={shop.name} url={profile} />
              <Link href={`/shops/${shop.slug}`} className={cn("text-link", underlineLink)}>
                {m.viewProfile}
              </Link>
              {/* Ticket 55: the share images, previewed and downloaded. */}
              <Link
                href={`/dashboard/shops/${shop.id}/share`}
                className={cn("text-link", underlineLink)}
              >
                {m.shareKitLink}
              </Link>
            </section>
          ) : null}
          {/* Ticket 50: the logo and photos, each checked by an editor before it can be public. */}
          <section aria-labelledby="media-title" className={cn(panel, "grid gap-3 p-6")}>
            <h2 id="media-title" className={cardTitle}>
              {messages.media.title}
            </h2>
            <p>{messages.media.linkBody}</p>
            <Link
              href={`/dashboard/shops/${shop.id}/media`}
              className={cn("text-link", underlineLink)}
            >
              {messages.media.link}
            </Link>
          </section>
          {prepta ? <PreptaPanel resource={prepta} /> : null}
          {/* Ticket 49 (FR-028): stepping back, and asking for removal as the owner, through the reports queue
              (ticket 47 adds its own removal and privacy type). */}
          <section aria-labelledby="unclaim-title" className={cn(panel, "grid gap-3 p-6")}>
            <h2 id="unclaim-title" className={cardTitle}>
              {m.unclaimTitle}
            </h2>
            <p>{m.unclaimBody}</p>
            <form id="unclaim-form" action={unclaim}>
              <input type="hidden" name="shop" value={shop.id} />
              <ConfirmSubmit
                form="unclaim-form"
                label={m.unclaim}
                title={format(m.unclaimConfirmTitle, { shop: shop.name })}
                body={m.unclaimConfirmBody}
                confirm={m.unclaimConfirm}
                cancel={m.cancel}
              />
            </form>
            <form action={requestRemovalAction} className="grid gap-3 border-t border-border pt-4">
              <input type="hidden" name="shop" value={shop.id} />
              <Label htmlFor="removal">{m.removalLabel}</Label>
              <p id="removal-hint" className="text-(length:--fs-small) text-muted-foreground">
                {m.removalHint}
              </p>
              <Textarea
                id="removal"
                name="why"
                required
                minLength={10}
                maxLength={1000}
                rows={3}
                aria-describedby={removalError ? "removal-hint removal-error" : "removal-hint"}
                aria-invalid={removalError ? true : undefined}
              />
              {removalError ? (
                <p id="removal-error" className={fieldError}>
                  {m.removalError}
                </p>
              ) : null}
              <Button type="submit" variant="secondary" className="justify-self-start">
                {m.removalSend}
              </Button>
            </form>
          </section>
        </aside>
      </div>
    </main>
  )
}
