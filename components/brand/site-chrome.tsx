import { ArrowUpRightIcon } from "lucide-react"
import Link from "next/link"
import { Suspense } from "react"

import { Lockup } from "@/components/brand/logo"
import { SiteNav, SiteNavView } from "@/components/brand/site-nav"
import { isDemoMode } from "@/lib/demo-mode"
import { around, messages } from "@/lib/messages"
import { preptaHref } from "@/lib/prepta"
import type { NavItem } from "@/lib/site-nav"

/* Site chrome (COMPONENT-STATES §6, atlas.css §6). Every string comes from the message catalogue (lib/messages.ts). */

/** The first focusable element on every page (FR-004): jumps past the chrome to `<main id="main">`. */
export function SkipLink() {
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-(--z-toast) focus:rounded-md focus:bg-ink focus:px-4 focus:py-3 focus:font-semibold focus:text-paper"
    >
      {messages.chrome.skipLink}
    </a>
  )
}

/**
 * Shown above the header whenever demo mode is on (COPY §10 demo watermark), never in production. DEMO_MODE is fixed at
 * build time (next.config.ts), so every page of one build agrees.
 */
export function DemoRibbon() {
  if (!isDemoMode(process.env.DEMO_MODE)) return null
  return (
    <aside
      data-demo-ribbon
      aria-label={messages.chrome.demoNotice}
      className="t-label bg-ink px-(--margin) py-1.5 text-center text-paper"
    >
      {messages.chrome.demoRibbon}
    </aside>
  )
}

/**
 * Sticky header: the lockup, the primary links and the "For shop owners" button from md up, and a Menu button with a
 * full-height sheet on phones. `usePathname` suspends below routes whose params are only known at request time (Cache
 * Components), so the navigation renders inside Suspense, with the same links minus the current-route mark as fallback.
 */
export function SiteHeader({
  items,
  cta,
  label = messages.chrome.primaryNav,
}: {
  items: NavItem[]
  cta?: NavItem
  label?: string
}) {
  const nav = { items, cta, label }
  return (
    <header className="site-header sticky top-0 z-(--z-header) border-b border-line bg-background/95 backdrop-blur-[10px]">
      <div className="page-container flex min-h-[60px] items-center gap-6 md:min-h-[72px]">
        <Lockup />
        {items.length > 0 || cta ? (
          <Suspense fallback={<SiteNavView {...nav} />}>
            <SiteNav {...nav} />
          </Suspense>
        ) : null}
      </div>
    </header>
  )
}

/** "PREPTA" in a maker credit: plain text, or the labelled outbound link once NEXT_PUBLIC_PREPTA_URL holds an https URL. */
export function MakerName() {
  const prepta = preptaHref(process.env.NEXT_PUBLIC_PREPTA_URL)
  return prepta ? (
    <a href={prepta} target="_blank" rel="noopener noreferrer">
      {messages.brand.maker}
      <ArrowUpRightIcon aria-hidden="true" className="inline size-4 align-text-top" />
      <span className="sr-only"> {messages.chrome.opensInNewTab}</span>
    </a>
  ) : (
    messages.brand.maker
  )
}

/**
 * Footer (prototype grid 4/4/4 from 1024px, stacked below): sample stripe and lockup, the long maker credit (COPY §2, approved D-027), and the
 * footer links. PREPTA stays plain text until NEXT_PUBLIC_PREPTA_URL holds an https URL; then it is a labelled outbound
 * link with only the static referral parameters of lib/prepta.ts (COPY §4, FR-033, D-036).
 */

export function SiteFooter({ items }: { items: NavItem[] }) {
  const [before, after] = around(messages.brand.longAttribution, "maker")
  return (
    <footer className="mt-24 border-t-2 border-ink pt-10 pb-12">
      <div className="page-container grid items-start gap-6 lg:grid-cols-12">
        <div className="grid gap-4 lg:col-span-4">
          <span className="sample-stripe" aria-hidden="true" />
          <Lockup />
        </div>
        <p className="text-(length:--fs-small) lg:col-span-4">
          {before}
          <MakerName />
          {after}
        </p>
        {items.length > 0 ? (
          <nav aria-label={messages.chrome.footerNav} className="lg:col-span-4">
            <ul className="flex flex-wrap gap-x-5.5 gap-y-2.5">
              {items.map(({ href, label }) => (
                <li key={href}>
                  <Link
                    href={href}
                    className="inline-flex min-h-11 items-center text-(length:--fs-small) text-foreground"
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
      </div>
    </footer>
  )
}
