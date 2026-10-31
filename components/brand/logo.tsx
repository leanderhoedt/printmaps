import Link from "next/link"

import { messages } from "@/lib/messages"
import { cn } from "@/lib/utils"

/*
 * Mark 1 "Sheet Point", pixel-hinted 32px (navigation size, LOGO-SPEC §3). Geometry is copied from
 * docs/brand/logo/psa-mark-32.svg (also in public/brand/). The sheet and crop marks use currentColor, so the
 * mark flips ink <-> paper with the theme; the point is the fixed --logo-point (#C2381F) in every theme.
 * Use at 32px only. Below 32px the tickless small mark applies (LOGO-SPEC §3).
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      aria-hidden="true"
      focusable="false"
      shapeRendering="crispEdges"
      className={cn("size-8 shrink-0", className)}
    >
      <path
        fill="currentColor"
        d="M1 8h5v2H1zM8 1h2v5H8zM26 8h5v2h-5zM22 1h2v5h-2zM1 22h5v2H1zM8 26h2v5H8zM26 22h5v2h-5zM22 26h2v5h-2zM8 8h16v16H8z"
      />
      <path fill="var(--logo-point)" d="M17 12h3v1h-3zM16 13h5v3h-5zM17 16h3v1h-3z" />
    </svg>
  )
}

/* Horizontal lockup (LOGO-SPEC §5): 32px mark, 12px gap, Space Grotesk 700 wordmark at 20px (18px on phones). */
export function Lockup({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label={messages.brand.home}
      className={cn("inline-flex items-center gap-3 text-foreground no-underline", className)}
    >
      <LogoMark />
      <span className="font-display text-(length:--fs-wordmark) font-bold tracking-[-0.02em] whitespace-nowrap">
        {messages.brand.name}
      </span>
    </Link>
  )
}
