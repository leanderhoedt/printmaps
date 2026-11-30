import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { z } from "zod"

import { CapabilityReview } from "@/components/admin/capability-review"
import { ConfirmSubmit } from "@/components/forms/confirm-submit"
import { StatusBadge } from "@/components/admin/status-badge"
import { MediaUploadForm } from "@/components/media/media-upload-form"
import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { Textarea } from "@/components/ui/textarea"
import { staffPage } from "@/lib/auth/staff"
import { appDb } from "@/lib/db/pool"
import { ENUMS } from "@/lib/db/types"
import { staffCapabilities, staffCapabilityProposals } from "@/lib/capability-updates"
import { staffOwners } from "@/lib/claims"
import { getFacetOptions } from "@/lib/discovery/facets"
import { filterIds, FACETS } from "@/lib/discovery/query"
import {
  isChangeable,
  MERGEABLE,
  privacyFlag,
  privacyMatches,
  privacyState,
  STATUS_CHANGE,
  listingWarnings,
  staffListings,
} from "@/lib/listings"
import { listingMedia } from "@/lib/media/assets"
import { mediaStoreAvailable } from "@/lib/media/store"
import { format, messages } from "@/lib/messages"
import { backLink, band, panel, underlineLink } from "@/lib/surface"
import { cn } from "@/lib/utils"

import {
  capabilityAction,
  changeListing,
  changeOwnershipAction,
  curateListing,
  reviewRepublicationAction,
  takeDownMediaAction,
  clearPrivacyMatchAction,
} from "../actions"

// Ticket 25 (FR-019, FR-034, FR-035, FR-048): one listing's status and map precision, and the change each allows, with
// a required reason; suppressing asks for confirmation (COMPONENT-STATES §1 Danger). The forms post to one Server Action
// with the state shown here, so a change made by someone else in between is reported, never overwritten. Ticket 31:
// closing, merging into another listing (both confirmed) and renaming.
export const instant = false

const m = messages.admin.listings
const mm = messages.admin.media
const pr = messages.admin.listings.privacyReview

/** The reason field; `help` says who reads it (the audit log, or also the former owner's email). */
function Reason({ id, help = m.reasonHelp }: { id: string; help?: string }) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{m.reasonLabel}</Label>
      <Textarea
        id={id}
        name="reason"
        required
        minLength={3}
        maxLength={500}
        rows={3}
        aria-describedby={`${id}-help`}
      />
      <p id={`${id}-help`} className="t-caption">
        {help}
      </p>
    </div>
  )
}

export default async function ListingPage({
  params,
  searchParams,
}: PageProps<"/admin/listings/[id]">) {
  const { actor, access } = await staffPage()
  const id = z.uuid().safeParse((await params).id).data
  if (!id) notFound()
  const [listings, owners, capabilities, proposals, facets, lock, media, warnings] =
    await Promise.all([
      staffListings(appDb(), actor),
      staffOwners(appDb(), actor, id),
      staffCapabilities(appDb(), actor, id),
      staffCapabilityProposals(appDb(), actor),
      getFacetOptions(),
      privacyState(appDb(), actor, id), // D-068
      listingMedia(appDb(), actor, id), // ticket 54
      listingWarnings(appDb(), actor, id), // geo-expansion 01: what the editor reviews before publishing
    ])
  // D-068 safeguards: editors see that a review is needed; admins see the matches and clear them.
  const admin = access.roles.includes("admin")
  const [flagged, matches] = await Promise.all([
    privacyFlag(appDb(), actor, id),
    admin ? privacyMatches(appDb(), actor, id) : Promise.resolve(null),
  ])
  if (!listings || !owners || !capabilities || !proposals || !media) redirect("/admin/mfa")
  const approved = media.filter((item) => item.status === "approved")
  // Ticket 51: every term's label, for the changes an owner proposes (active ones; a listed one keeps its own).
  const labels = new Map([
    ...FACETS.flatMap((f) => filterIds(facets, f).map((o) => [o.id, o.label] as const)),
    ...capabilities.map((c) => [c.termId, c.label] as const),
  ])
  const listing = listings.find((l) => l.id === id)
  if (!listing) notFound()
  const query = await searchParams
  const asked =
    typeof query.done === "string" && Object.hasOwn(m.done, query.done) ? query.done : null
  // Ticket 31: a closed listing restored from a suppression is closed again, never public.
  const done = asked === "restore" && listing.status === "archived" ? "restoreClosed" : asked
  const error =
    typeof query.error === "string" && Object.hasOwn(m.errors, query.error) ? query.error : null
  const notice =
    typeof query.notice === "string" && Object.hasOwn(m.notice, query.notice) ? query.notice : null
  // D-068: a listing removed at someone's request, or with a request waiting, is not restored by the ordinary action.
  const locked = lock !== null && listing.status === "suppressed"
  const change = isChangeable(listing.status) && !locked ? STATUS_CHANGE[listing.status] : null
  const action = change && {
    label: m[change],
    help: change === "restore" && listing.archivedAt ? m.restoreClosedHelp : m[`${change}Help`],
  }

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin/listings" className={backLink}>
        {m.back}
      </Link>
      <h1 className="t-h1 mt-4 break-words">{listing.name}</h1>
      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-muted-foreground">
        <StatusBadge status={listing.status} />
        <span>
          {[
            listing.place,
            format(m.precisionLine, { precision: m.precision[listing.precision] }),
          ].join(" · ")}
        </span>
      </div>
      {listing.reason ? (
        <p className="mt-2 max-w-reading">
          {format(m.lastChange, {
            date: listing.changedAt?.slice(0, 10) ?? "",
            reason: listing.reason,
          })}
        </p>
      ) : null}
      {listing.status === "published" ? (
        <p className="mt-2">
          <Link href={`/shops/${listing.slug}`} className={cn("text-link", underlineLink)}>
            {m.viewProfile}
          </Link>
        </p>
      ) : null}

      {done ? (
        <p role="status" className={cn(band, "mt-6 max-w-reading")}>
          {m.done[done as keyof typeof m.done]}
          {notice ? ` ${m.notice[notice as keyof typeof m.notice]}` : null}
        </p>
      ) : null}
      {error ? (
        <div className="mt-6 max-w-reading">
          <AlertBanner>{m.errors[error as keyof typeof m.errors]}</AlertBanner>
        </div>
      ) : null}

      <div className="mt-10 grid max-w-reading gap-8">
        {locked ? (
          <section aria-labelledby="privacy-title" className={cn(panel, "p-6")}>
            <h2 id="privacy-title" className="t-h3">
              {lock === "removed" ? m.privacyTitle : m.statusTitle}
            </h2>
            <p className="mt-2">{lock === "removed" ? m.privacyRemovedBody : m.privacyOpenBody}</p>
            {lock === "removed" && access.roles.includes("admin") ? (
              <form action={reviewRepublicationAction} className="mt-5 grid gap-3">
                <input type="hidden" name="shop" value={listing.id} />
                <Label htmlFor="review-reason">{m.reviewLabel}</Label>
                <p id="review-hint" className="text-(length:--fs-small) text-muted-foreground">
                  {m.reviewHint}
                </p>
                <Textarea
                  id="review-reason"
                  name="reason"
                  required
                  minLength={20}
                  maxLength={1000}
                  rows={3}
                  aria-describedby="review-hint"
                />
                <Button type="submit" variant="secondary" className="justify-self-start">
                  {m.reviewSubmit}
                </Button>
              </form>
            ) : lock === "removed" ? (
              <p className="mt-2 text-(length:--fs-small) text-muted-foreground">
                {m.reviewAdminsOnly}
              </p>
            ) : null}
          </section>
        ) : null}
        {action ? (
          <section aria-labelledby="status-title" className={cn(panel, "p-6")}>
            <h2 id="status-title" className="t-h3">
              {m.statusTitle}
            </h2>
            <p className="mt-2 text-(length:--fs-small)">{action.help}</p>
            {/* ADR-0012 §4, §6: shown again where the listing is published (the import preview showed it first). */}
            {change !== "suppress"
              ? warnings?.map((w) => (
                  <p key={w} className="mt-2 font-semibold">
                    {m.placeWarnings[w]}
                  </p>
                ))
              : null}
            <form id="status-form" action={changeListing} className="mt-5 grid gap-5">
              <input type="hidden" name="kind" value="status" />
              <input type="hidden" name="shop" value={listing.id} />
              <input type="hidden" name="seen" value={listing.status} />
              <Reason id="status-reason" />
              {change === "suppress" ? (
                <ConfirmSubmit
                  form="status-form"
                  label={action.label}
                  title={format(m.confirmTitle, { name: listing.name })}
                  body={listing.archivedAt ? m.confirmClosedBody : m.confirmBody}
                  confirm={m.confirmAction}
                  cancel={m.cancel}
                />
              ) : (
                <Button type="submit" className="justify-self-start">
                  {action.label}
                </Button>
              )}
            </form>
          </section>
        ) : null}

        <CapabilityReview
          shop={listing.id}
          capabilities={capabilities}
          proposals={proposals.filter((p) => p.shopId === listing.id)}
          labels={labels}
          action={capabilityAction}
        />

        {listing.status === "published" ? (
          <section aria-labelledby="archive-title" className={cn(panel, "p-6")}>
            <h2 id="archive-title" className="t-h3">
              {m.archiveTitle}
            </h2>
            <p className="mt-2 text-(length:--fs-small)">{m.archiveHelp}</p>
            <form id="archive-form" action={curateListing} className="mt-5 grid gap-5">
              <input type="hidden" name="kind" value="archive" />
              <input type="hidden" name="shop" value={listing.id} />
              <Reason id="archive-reason" />
              <ConfirmSubmit
                form="archive-form"
                label={m.archive}
                title={format(m.archiveConfirmTitle, { name: listing.name })}
                body={m.archiveConfirmBody}
                confirm={m.archive}
                cancel={m.cancel}
              />
            </form>
          </section>
        ) : null}

        {MERGEABLE.some((s) => s === listing.status) ? (
          <section aria-labelledby="merge-title" className={cn(panel, "p-6")}>
            <h2 id="merge-title" className="t-h3">
              {m.mergeTitle}
            </h2>
            <p className="mt-2 text-(length:--fs-small)">{m.mergeHelp}</p>
            <form id="merge-form" action={curateListing} className="mt-5 grid gap-5">
              <input type="hidden" name="kind" value="merge" />
              <input type="hidden" name="shop" value={listing.id} />
              <input type="hidden" name="seen" value={listing.status} />
              <div className="grid gap-2">
                <Label htmlFor="merge-canonical">{m.mergeLabel}</Label>
                <Input
                  id="merge-canonical"
                  name="canonical"
                  required
                  maxLength={300}
                  autoComplete="off"
                  aria-describedby="merge-canonical-help"
                />
                <p id="merge-canonical-help" className="t-caption">
                  {m.mergeFieldHelp}
                </p>
              </div>
              <Reason id="merge-reason" />
              <ConfirmSubmit
                form="merge-form"
                label={m.merge}
                title={format(m.mergeConfirmTitle, { name: listing.name })}
                body={m.mergeConfirmBody}
                confirm={m.merge}
                cancel={m.cancel}
              />
            </form>
          </section>
        ) : null}

        {!listing.archivedAt ? (
          <section aria-labelledby="rename-title" className={cn(panel, "p-6")}>
            <h2 id="rename-title" className="t-h3">
              {m.renameTitle}
            </h2>
            <p className="mt-2 text-(length:--fs-small)">{m.renameHelp}</p>
            <form action={curateListing} className="mt-5 grid gap-5">
              <input type="hidden" name="kind" value="rename" />
              <input type="hidden" name="shop" value={listing.id} />
              <input type="hidden" name="seen" value={listing.slug} />
              <div className="grid gap-2">
                <Label htmlFor="rename-name">{m.renameLabel}</Label>
                <Input
                  id="rename-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={120}
                  defaultValue={listing.name}
                />
              </div>
              <Reason id="rename-reason" />
              <Button type="submit" variant="secondary" className="justify-self-start">
                {m.rename}
              </Button>
            </form>
          </section>
        ) : null}

        <section aria-labelledby="precision-title" className={cn(panel, "p-6")}>
          <h2 id="precision-title" className="t-h3">
            {m.precisionTitle}
          </h2>
          <p className="mt-2 text-(length:--fs-small)">{m.precisionHelp}</p>
          <form action={changeListing} className="mt-5 grid gap-5">
            <input type="hidden" name="kind" value="precision" />
            <input type="hidden" name="shop" value={listing.id} />
            <input type="hidden" name="seen" value={listing.precision} />
            <div className="grid gap-2">
              <Label htmlFor="target">{m.precisionLabel}</Label>
              <NativeSelect id="target" name="target" required defaultValue="">
                <NativeSelectOption value="" disabled>
                  {m.precision[listing.precision]}
                </NativeSelectOption>
                {ENUMS.location_precision
                  .filter((p) => p !== listing.precision)
                  .map((p) => (
                    <NativeSelectOption
                      key={p}
                      value={p}
                      disabled={p === "exact" && !listing.hasPoint}
                    >
                      {p === "exact" && !listing.hasPoint ? m.precisionNoPoint : m.precision[p]}
                    </NativeSelectOption>
                  ))}
              </NativeSelect>
            </div>
            <Reason id="precision-reason" />
            <Button type="submit" variant="secondary" className="justify-self-start">
              {m.changePrecision}
            </Button>
          </form>
        </section>

        {/* Ticket 49 (FR-028, FR-025): ending an ownership in a dispute; a transfer is a claim approved with an
            override (ticket 39). */}
        <section aria-labelledby="owners-title" className={cn(panel, "p-6")}>
          <h2 id="owners-title" className="t-h3">
            {m.ownersTitle}
          </h2>
          <p className="mt-2 text-(length:--fs-small)">{m.ownersHelp}</p>
          {owners.length ? (
            <ul className="mt-5 grid gap-6">
              {owners.map((owner, i) => (
                <li key={owner.userId} className="grid gap-3">
                  <p className="font-semibold break-words">
                    {format(m.ownerSince, {
                      email: owner.email,
                      date: owner.grantedAt.slice(0, 10),
                    })}
                  </p>
                  <form id={`owner-${i}`} action={changeOwnershipAction} className="grid gap-4">
                    <input type="hidden" name="shop" value={listing.id} />
                    <input type="hidden" name="owner" value={owner.userId} />
                    <Reason id={`owner-${i}-reason`} help={m.endReasonHelp} />
                    <div className="grid gap-2">
                      <Label htmlFor={`owner-${i}-successor`}>{m.successorLabel}</Label>
                      <Input
                        id={`owner-${i}-successor`}
                        name="successor"
                        type="email"
                        autoComplete="off"
                        maxLength={254}
                        aria-describedby={`owner-${i}-successor-help`}
                      />
                      <p id={`owner-${i}-successor-help`} className="t-caption">
                        {m.successorHelp}
                      </p>
                    </div>
                    <ConfirmSubmit
                      form={`owner-${i}`}
                      label={m.endOwnership}
                      title={format(m.endOwnershipConfirmTitle, {
                        email: owner.email,
                        name: listing.name,
                      })}
                      body={m.endOwnershipConfirmBody}
                      confirm={m.endOwnership}
                      cancel={m.cancel}
                    />
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted-foreground">{m.ownersEmpty}</p>
          )}
        </section>
        {/* D-068 safeguards: a listing that may re-create a business removed for privacy reasons waits for an admin. */}
        {flagged || matches?.length ? (
          <section aria-labelledby="privacy-review-title" className={cn(panel, "p-6")}>
            <h2 id="privacy-review-title" className="t-h3">
              {pr.title}
            </h2>
            {flagged ? <p className="mt-2 max-w-reading">{pr.flagged}</p> : null}
            {matches?.length ? (
              <>
                <p className="mt-2 max-w-reading text-(length:--fs-small)">{pr.adminLede}</p>
                <ul className="mt-5 grid gap-6">
                  {matches.map((match, i) => (
                    <li key={match.removed} className="grid gap-3">
                      <p className="font-semibold break-words">
                        <Link href={`/admin/listings/${match.removed}`} className={underlineLink}>
                          {match.name}
                        </Link>
                        {" · "}
                        {match.reasons.map((r) => pr.reasons[r]).join(", ")}
                      </p>
                      {match.cleared ? (
                        <p className="t-caption">{pr.cleared}</p>
                      ) : (
                        <form action={clearPrivacyMatchAction} className="grid gap-4">
                          <input type="hidden" name="shop" value={listing.id} />
                          <input type="hidden" name="removed" value={match.removed} />
                          <div className="grid gap-2">
                            <Label htmlFor={`privacy-${i}-reason`}>{pr.reasonLabel}</Label>
                            <Textarea
                              id={`privacy-${i}-reason`}
                              name="reason"
                              required
                              minLength={20}
                              maxLength={1000}
                              rows={3}
                            />
                          </div>
                          <Button type="submit" variant="secondary" className="justify-self-start">
                            {pr.clear}
                          </Button>
                        </form>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </section>
        ) : null}
        {/* Ticket 54: the approved images, each with its takedown (rights ended or disputed). */}
        <section aria-labelledby="media-takedown-title" className={cn(panel, "p-6")}>
          <h2 id="media-takedown-title" className="t-h3">
            {mm.takedownTitle}
          </h2>
          <p className="mt-2 text-(length:--fs-small)">{mm.takedownHelp}</p>
          {approved.length ? (
            <ul className="mt-5 grid gap-6">
              {approved.map((item, i) => (
                <li key={item.id} className="grid gap-3 md:grid-cols-[8rem_minmax(0,1fr)]">
                  {/* eslint-disable-next-line @next/next/no-img-element -- a stored file, read with the staff session */}
                  <img
                    src={`/admin/media/${item.id}/file`}
                    alt="" // its description follows
                    data-media={item.id}
                    className="max-h-32 w-32 rounded-md border border-line bg-muted object-contain"
                  />
                  <div className="grid content-start gap-2">
                    <p className="break-words">{item.altText}</p>
                    <p className="t-caption">
                      {mm.uses}:{" "}
                      {item.allowedUses.map((use) => messages.media.uses[use]).join(", ")}
                    </p>
                    <form id={`media-${i}`} action={takeDownMediaAction}>
                      <input type="hidden" name="shop" value={listing.id} />
                      <input type="hidden" name="media" value={item.id} />
                      <ConfirmSubmit
                        form={`media-${i}`}
                        label={mm.takedown}
                        title={mm.takedownConfirmTitle}
                        body={mm.takedownConfirmBody}
                        confirm={mm.takedown}
                        cancel={m.cancel}
                      />
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 text-muted-foreground">{mm.takedownEmpty}</p>
          )}
        </section>
        {/* Ticket 50: an editor adds a logo or photo; it waits in the media queue like an owner's. */}
        <section aria-labelledby="media-upload-title" className="grid gap-4">
          <h2 id="media-upload-title" className="t-h3">
            {mm.uploadTitle}
          </h2>
          <p className="max-w-reading">{messages.media.staffLede}</p>
          {mediaStoreAvailable() ? (
            <MediaUploadForm listing={listing.id} endpoint="/admin/media/upload" />
          ) : (
            <AlertBanner>{messages.media.unavailable}</AlertBanner>
          )}
        </section>
      </div>
    </main>
  )
}
