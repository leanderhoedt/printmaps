import type { Metadata } from "next"
import localFont from "next/font/local"
import { Suspense } from "react"

import { ActivityTracker } from "@/components/activity/activity-beacon"
import { DemoRibbon, SiteFooter, SiteHeader, SkipLink } from "@/components/brand/site-chrome"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { messages } from "@/lib/messages"
import { SITE_ROBOTS } from "@/lib/seo"
import { siteUrl } from "@/lib/site-url"
import { FOOTER_NAV, OWNER_CTA, PRIMARY_NAV } from "@/lib/site-nav"
import "./globals.css"
import "./fonts.css"

// DESIGN-TOKENS §3. Bundled OFL files (app/fonts/README.md), so the build needs no network (ticket 02).
// The CSS variables sit on <html> so Tailwind's font-sans / font-display / font-mono resolve everywhere. next/font/local
// names each font family after its constant, so the constants carry the family names. These hold Latin-1; fonts.css adds
// the other European letters to the same families.
const spaceGrotesk = localFont({
  src: "./fonts/space-grotesk-latin-wght.woff2",
  weight: "300 700",
  variable: "--font-space-grotesk",
})
const ibmPlexSans = localFont({
  src: [
    { path: "./fonts/ibm-plex-sans-400-latin1.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-sans-500-latin1.woff2", weight: "500" },
    { path: "./fonts/ibm-plex-sans-600-latin1.woff2", weight: "600" },
  ],
  variable: "--font-ibm-plex-sans",
})
// A metric-matched fallback exists only for proportional faces, so the mono stack falls back to ui-monospace.
const ibmPlexMono = localFont({
  src: [
    { path: "./fonts/ibm-plex-mono-400-latin1.woff2", weight: "400" },
    { path: "./fonts/ibm-plex-mono-500-latin1.woff2", weight: "500" },
  ],
  variable: "--font-ibm-plex-mono",
  adjustFontFallback: false,
})

export const metadata: Metadata = {
  // Canonical and Open Graph URLs resolve against the configured origin, never localhost (lib/site-url.ts).
  metadataBase: siteUrl(),
  title: { default: messages.brand.name, template: `%s · ${messages.brand.name}` },
  description: messages.brand.description,
  // Ticket 29: link previews unfurl large; X reads the Open Graph image (opengraph-image routes).
  twitter: { card: "summary_large_image" },
  // Not a public page yet: only the public-release gate changes this (lib/seo.ts, CLAUDE.md, docs/06).
  robots: SITE_ROBOTS,
  // Favicon wiring from docs/brand/logo/LOGO-SPEC.md §4.
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/psa-favicon-tile-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/psa-favicon-tile-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: "/brand/psa-app-icon-180.png",
  },
}

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${ibmPlexSans.variable} ${ibmPlexMono.variable}`}
    >
      <body className="flex min-h-dvh flex-col">
        <TooltipProvider>
          <SkipLink />
          <DemoRibbon />
          <SiteHeader items={PRIMARY_NAV} cta={OWNER_CTA} />
          {children}
          <SiteFooter items={FOOTER_NAV} />
        </TooltipProvider>
        <Toaster />
        {/* Ticket 44: the previous path in memory (never stored or sent), and website clicks counted. */}
        <Suspense fallback={null}>
          <ActivityTracker />
        </Suspense>
      </body>
    </html>
  )
}
