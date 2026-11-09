"use client"

import { cva } from "class-variance-authority"
import { MenuIcon } from "lucide-react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import { Button } from "@/components/ui/button"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import chromeMessages from "@/messages/en/chrome.json"
import type { NavItem } from "@/lib/site-nav"

// Only the namespaces this module shows, so a client bundle carries no other strings (lib/messages.ts).
const messages = { chrome: chromeMessages }

/*
 * Client leaves of the header (COMPONENT-STATES §6, atlas.css §6). The current route needs the pathname and the phone
 * menu needs a sheet. SiteNavView takes the current path as a prop and uses no hooks, so the header can render it as
 * the Suspense fallback while `usePathname` waits for a route's params (Cache Components; see site-chrome.tsx).
 */
export type SiteNavProps = { items: NavItem[]; cta?: NavItem; label: string }

// The current route is underlined in vermilion ink (aria-current="page"); hover underlines in ink.
const navLink = cva(
  "text-foreground no-underline underline-offset-8 aria-[current=page]:underline aria-[current=page]:decoration-vermillion-ink aria-[current=page]:decoration-2",
  {
    variants: {
      place: {
        header: "inline-block py-2.5 text-(length:--fs-control-sm) font-medium hover:underline",
        sheet:
          "flex min-h-14 items-center border-b border-line font-display text-(length:--fs-title-sm) font-medium tracking-[-0.01em]",
      },
    },
  },
)

export function SiteNav(props: SiteNavProps) {
  return <SiteNavView {...props} current={usePathname()} />
}

export function SiteNavView({ items, cta, label, current }: SiteNavProps & { current?: string }) {
  const currentIf = (href: string) => (current === href ? "page" : undefined)
  return (
    <>
      {items.length > 0 ? (
        <nav aria-label={label} className="ml-auto max-md:hidden">
          <ul className="flex items-center gap-7">
            {items.map(({ href, label: text }) => (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={currentIf(href)}
                  className={navLink({ place: "header" })}
                >
                  {text}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      {cta ? (
        <Button
          asChild
          variant="secondary"
          size="sm"
          className={items.length > 0 ? "max-md:hidden" : "ml-auto max-md:hidden"}
        >
          <Link href={cta.href} aria-current={currentIf(cta.href)}>
            {cta.label}
          </Link>
        </Button>
      ) : null}
      <Sheet>
        <SheetTrigger asChild>
          <Button variant="secondary" size="sm" className="ml-auto md:hidden">
            <MenuIcon aria-hidden="true" />
            {messages.chrome.menu}
          </Button>
        </SheetTrigger>
        <SheetContent
          side="right"
          closeLabel={messages.chrome.closeMenu}
          aria-describedby={undefined}
        >
          <SheetHeader>
            <SheetTitle>{messages.chrome.menuTitle}</SheetTitle>
          </SheetHeader>
          <nav aria-label={label} className="px-4">
            <ul>
              {items.map(({ href, label: text }) => (
                <li key={href}>
                  <SheetClose asChild>
                    <Link
                      href={href}
                      aria-current={currentIf(href)}
                      className={navLink({ place: "sheet" })}
                    >
                      {text}
                    </Link>
                  </SheetClose>
                </li>
              ))}
            </ul>
            {cta ? (
              <SheetClose asChild>
                <Button asChild variant="secondary" className="mt-4 w-full">
                  <Link href={cta.href} aria-current={currentIf(cta.href)}>
                    {cta.label}
                  </Link>
                </Button>
              </SheetClose>
            ) : null}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  )
}
