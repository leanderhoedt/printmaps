import Link from "next/link"
import { notFound } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AlertBanner } from "@/components/brand/alert-banner"
import { staffPage } from "@/lib/auth/staff"
import { messages } from "@/lib/messages"
import { backLink, panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

// Ticket 59 (FR-052.6): an admin answers an access request: everything linked to one email address, as a JSON file. The
// form posts to ./export (a route, so the answer is a download); the export is audited without the address.
export const instant = false

const m = messages.admin.privacy

export const metadata = { title: m.title }

export default async function PrivacyExportPage({ searchParams }: PageProps<"/admin/privacy">) {
  const { access } = await staffPage()
  if (!access.roles.includes("admin")) notFound()
  const { error } = await searchParams
  return (
    <main id="main" className="page-container flex-1 py-10 md:py-14">
      <Link href="/admin" className={backLink}>
        {messages.admin.eyebrow}
      </Link>
      <h1 className="t-h1 mt-4">{m.title}</h1>
      <p className="mt-4 max-w-reading">{m.lede}</p>
      {error === "invalid" ? (
        <div className="mt-6">
          <AlertBanner>{m.invalid}</AlertBanner>
        </div>
      ) : null}
      <form
        method="post"
        action="/admin/privacy/export"
        className={cn(panel, "mt-8 grid max-w-reading gap-3 p-6")}
      >
        <Label htmlFor="export-email">{m.emailLabel}</Label>
        <Input
          id="export-email"
          name="email"
          type="email"
          required
          maxLength={254}
          autoComplete="off"
        />
        <p className="t-caption text-muted-foreground">{m.emailHelp}</p>
        <Button type="submit" className="justify-self-start">
          {m.submit}
        </Button>
      </form>
      <p className="mt-6 max-w-reading t-caption text-muted-foreground">{m.contents}</p>
    </main>
  )
}
