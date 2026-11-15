import Link from "next/link"

import { AlertBanner } from "@/components/brand/alert-banner"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select"
import { staffPage } from "@/lib/auth/staff"
import { checkboxLabel } from "@/lib/field-control"
import { format, messages } from "@/lib/messages"
import { SIZES, TEMPLATE_SIZES, type Size, type Template } from "@/lib/social/cards"
import { HEADLINE_MAX, socialPlaces, socialShops, socialTerms } from "@/lib/social/data"
import { readSocialQuery, socialCard, type SocialError } from "@/lib/social/image"
import { shareMedia } from "@/lib/social/media"
import { getPublishedShop } from "@/lib/shops/profile"
import { backLink, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 43 (FR-041, FR-040; docs/04 editorial safeguards): editors make Instagram posts, stories and link cards from
// live data, with no developer. A GET form: the chosen template, size and subject
// come back as a preview drawn by /admin/social/image and a download of the same PNG. Proxy answers 404 or 403 first;
// the page and the image route check again.
export const instant = false

const m = messages.admin.social

export const metadata = { title: m.title }

function Field({
  id,
  label,
  help,
  children,
}: {
  id: string
  label: string
  help?: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {help ? (
        <p id={`${id}-help`} className="t-caption">
          {help}
        </p>
      ) : null}
    </div>
  )
}

export default async function SocialPage({ searchParams }: PageProps<"/admin/social">) {
  await staffPage()
  const raw = Object.fromEntries(
    Object.entries(await searchParams).flatMap(([k, v]) =>
      typeof v === "string" && v ? [[k, v]] : [],
    ),
  )
  const [places, processes, finishings, shops] = await Promise.all([
    socialPlaces(),
    socialTerms("process"),
    socialTerms("finishing"),
    socialShops(),
  ])
  const read = raw.template ? readSocialQuery(raw) : null
  const query = read && "query" in read ? read.query : null
  const card = query ? await socialCard(query) : null
  const error: SocialError | null =
    read && "error" in read
      ? read.error
      : card === "media" || card === "credit"
        ? card
        : query && !card
          ? "empty"
          : null
  // Ticket 63 (FR-041): a spotlight may show one of the chosen shop's images allowed for share assets, and only those.
  const chosenShop = raw.shop ? await getPublishedShop(raw.shop) : null
  const images = chosenShop ? await shareMedia(chosenShop.id) : []
  const src = query && !error ? `/admin/social/image?${new URLSearchParams(raw)}` : null
  const size = query ? SIZES[query.size] : null
  const value = (key: string, fallback = "") => raw[key] ?? fallback

  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
        <form
          method="get"
          action="/admin/social"
          className={cn(panel, "grid content-start gap-5 p-6")}
        >
          {error ? <AlertBanner>{m.errors[error]}</AlertBanner> : null}
          <Field id="template" label={m.templateLabel}>
            <NativeSelect
              id="template"
              name="template"
              defaultValue={value("template", "printMap")}
            >
              {(Object.keys(TEMPLATE_SIZES) as Template[]).map((t) => (
                <NativeSelectOption key={t} value={t}>
                  {m.templates[t]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="size" label={m.sizeLabel}>
            <NativeSelect id="size" name="size" defaultValue={value("size", "post")}>
              {(Object.keys(SIZES) as Size[]).map((s) => (
                <NativeSelectOption key={s} value={s}>
                  {m.sizes[s]}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="place" label={m.placeLabel}>
            <NativeSelect id="place" name="place" defaultValue={value("place")}>
              <NativeSelectOption value="">{m.everywhere}</NativeSelectOption>
              {places.map((p) => (
                <NativeSelectOption key={p.slug} value={p.slug}>
                  {`${p.name} (${p.shops})`}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="process" label={m.processLabel}>
            <NativeSelect id="process" name="process" defaultValue={value("process", "digital")}>
              {processes.map((t) => (
                <NativeSelectOption key={t.id} value={t.id}>
                  {t.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="finishing" label={m.finishingLabel}>
            <NativeSelect id="finishing" name="finishing" defaultValue={value("finishing")}>
              <NativeSelectOption value="">—</NativeSelectOption>
              {finishings.map((t) => (
                <NativeSelectOption key={t.id} value={t.id}>
                  {t.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="shop" label={m.shopLabel} help={m.spotlightRule}>
            <NativeSelect
              id="shop"
              name="shop"
              defaultValue={value("shop")}
              aria-describedby="shop-help"
            >
              <NativeSelectOption value="">—</NativeSelectOption>
              {shops.map((s) => (
                <NativeSelectOption key={s.slug} value={s.slug}>
                  {s.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field id="media" label={m.mediaLabel} help={m.mediaHelp}>
            <NativeSelect
              id="media"
              name="media"
              defaultValue={value("media")}
              aria-describedby="media-help"
              aria-invalid={error === "media" || error === "credit" || undefined}
            >
              <NativeSelectOption value="">{m.mediaNone}</NativeSelectOption>
              {images.map((i) => (
                <NativeSelectOption key={i.id} value={i.id}>
                  {format(m.mediaOption, {
                    kind: m.mediaKinds[i.kind],
                    alt: i.alt,
                    credit: i.credit,
                  })}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Label className={checkboxLabel}>
            <Checkbox
              name="agreed"
              value="1"
              defaultChecked={value("agreed") === "1"}
              aria-invalid={error === "agreed" || undefined}
            />
            {m.agreedLabel}
          </Label>
          <Field id="number" label={m.numberLabel}>
            <Input
              id="number"
              name="number"
              type="number"
              min={1}
              max={99}
              defaultValue={value("number", "1")}
            />
          </Field>
          <Field id="headline" label={m.headlineLabel} help={m.headlineHelp}>
            <Input
              id="headline"
              name="headline"
              maxLength={HEADLINE_MAX}
              defaultValue={value("headline")}
              aria-describedby="headline-help"
              aria-invalid={error === "headline" || undefined}
            />
          </Field>
          <Button type="submit" className="justify-self-start">
            {m.make}
          </Button>
        </form>

        {src && size && query ? (
          <section
            aria-labelledby="preview"
            className="grid content-start justify-items-start gap-4"
          >
            <h2 id="preview" className="t-h3">
              {m.previewTitle}
            </h2>
            {/* eslint-disable-next-line @next/next/no-img-element -- a live, staff-only PNG; nothing to optimise */}
            <img
              src={src}
              width={size.width}
              height={size.height}
              alt={format(m.previewAlt, {
                template: m.templates[query.template],
                size: m.sizes[query.size],
              })}
              className="h-auto max-h-[80vh] w-auto max-w-full border border-border"
            />
            <Button asChild variant="secondary">
              <a href={`${src}&download=1`} download>
                {m.download}
              </a>
            </Button>
          </section>
        ) : null}
      </div>
    </main>
  )
}
