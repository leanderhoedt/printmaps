import type { Metadata } from "next"
import localFont from "next/font/local"

import { SiteFooter, SiteHeader } from "@/components/brand/site-chrome"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import "./globals.css"

// DESIGN-TOKENS §3. Bundled OFL files (app/fonts/README.md), so the build needs no network (ticket 02).
// The CSS variables sit on <html> so Tailwind's font-sans / font-display / font-mono resolve everywhere. next/font/local
// names each font family after its constant, so the constants carry the family names.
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
  title: { default: "Print Shop Atlas", template: "%s · Print Shop Atlas" },
  description: "Print Shop Atlas application scaffold. Stack check only; no listings yet.",
  // Not a public page yet. Remove only with the public-release gate (CLAUDE.md, docs/06).
  robots: { index: false, follow: false },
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
          <a
            href="#main"
            className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-(--z-toast) focus:rounded-md focus:bg-ink focus:px-4 focus:py-3 focus:font-semibold focus:text-paper"
          >
            Skip to main content
          </a>
          <SiteHeader />
          {children}
          <SiteFooter />
        </TooltipProvider>
        <Toaster />
      </body>
    </html>
  )
}
