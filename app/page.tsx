import { ArrowRightIcon } from "lucide-react"
import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function Home() {
  return (
    <main id="main" className="page-container flex-1 py-16 md:py-24">
      <p className="t-label text-muted-foreground">Stack check · not a product page</p>
      <h1 className="t-h1 mt-4 max-w-[18ch]">The frontend stack is in place.</h1>
      <p className="t-lede mt-6 max-w-reading">
        This build only proves the stack: Next.js, Tailwind CSS v4 and shadcn/ui, restyled with the
        approved brand tokens. There are no shops, search or map here yet.
      </p>
      <Button asChild size="lg" className="mt-8">
        <Link href="/design-system">
          Open the design system check
          <ArrowRightIcon aria-hidden="true" />
        </Link>
      </Button>
    </main>
  )
}
