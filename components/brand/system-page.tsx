import type { ReactNode } from "react"

/** Layout for system pages (404, error): eyebrow, heading, lede and optional actions (COPY §13). */
export function SystemPage({
  eyebrow,
  title,
  lede,
  children,
  kind,
}: {
  /** Which system page this is, for the e2e guard that no test passes on an error page (tests/e2e/fixtures.ts). */
  kind?: "error"
  eyebrow: string
  title: string
  lede: string
  children?: ReactNode
}) {
  return (
    <main id="main" data-system-page={kind} className="page-container flex-1 py-16 md:py-24">
      <p className="t-label text-muted-foreground">{eyebrow}</p>
      <h1 className="t-h1 mt-4">{title}</h1>
      <p className="t-lede mt-4 max-w-reading">{lede}</p>
      {children}
    </main>
  )
}
