import { Lockup } from "@/components/brand/logo"

/*
 * Header (atlas.css §6, COMPONENT-STATES §6): sticky, hairline rule, lockup left. There is no theme switch: the colour scheme
 * follows the system preference. The tag marks this build as a stack check, not product.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-(--z-header) border-b border-line bg-background/95 backdrop-blur-[10px]">
      <div className="page-container flex min-h-[60px] items-center gap-6 md:min-h-[72px]">
        <Lockup />
        <span className="t-label hidden rounded-sm border border-line px-1.5 pt-1 pb-[3px] text-muted-foreground lg:inline">
          Stack check
        </span>
      </div>
    </header>
  )
}

/*
 * Footer (COMPONENT-STATES §6): ink section rule, sample stripe (S8), lockup and the long maker credit.
 * The credit string is COPY.md §2 verbatim (approved D-027). PREPTA stays plain text until a URL is configured (COPY §4).
 */
export function SiteFooter() {
  return (
    <footer className="mt-24 border-t-2 border-ink pt-10 pb-12">
      <div className="page-container grid items-start gap-6 md:grid-cols-12">
        <div className="grid gap-4 md:col-span-4">
          <span className="sample-stripe" aria-hidden="true" />
          <Lockup />
        </div>
        <p className="text-(length:--fs-small) md:col-span-8 md:max-w-reading">
          Print Shop Atlas is a free print-industry resource, a project by PREPTA. Listings are
          never ranked by commercial affiliation.
        </p>
      </div>
    </footer>
  )
}
