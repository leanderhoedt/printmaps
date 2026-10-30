import type { Metadata } from "next"
import { IBM_Plex_Mono, IBM_Plex_Sans, Space_Grotesk } from "next/font/google"

import { SiteFooter, SiteHeader } from "@/components/brand/site-chrome"
import { ThemeProvider } from "@/components/theme-provider"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import "./globals.css"

// DESIGN-TOKENS §3. Self-hosted by next/font at build time: no runtime requests to Google.
// The CSS variables sit on <html> so Tailwind's font-sans / font-display / font-mono resolve everywhere.
const display = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-space-grotesk",
})
const text = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-ibm-plex-sans",
})
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-ibm-plex-mono",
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
      className={`${display.variable} ${text.variable} ${mono.variable}`}
      suppressHydrationWarning
    >
      <body className="flex min-h-dvh flex-col">
        <ThemeProvider
          attribute="data-theme"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          <TooltipProvider>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-4 focus:z-60 focus:rounded-md focus:bg-ink focus:px-4 focus:py-3 focus:font-semibold focus:text-paper"
            >
              Skip to main content
            </a>
            <SiteHeader />
            {children}
            <SiteFooter />
          </TooltipProvider>
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
