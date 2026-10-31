"use client"

import Script from "next/script"
import { useEffect, useRef, useState } from "react"

declare global {
  interface Window {
    turnstile?: {
      render(element: HTMLElement, options: Record<string, unknown>): string
      remove(widgetId: string): void
    }
  }
}

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY

/**
 * Cloudflare Turnstile in a form (D-037): the challenge adds `cf-turnstile-response` to the form, and the Server Action
 * checks it. It stays invisible unless Cloudflare needs an interaction. Without a site key (local work and tests,
 * offline) it renders nothing, and only demo mode lets the server skip the check (lib/auth/captcha.ts).
 */
export function TurnstileField() {
  const box = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!SITE_KEY || !ready || !box.current || !window.turnstile) return
    const id = window.turnstile.render(box.current, {
      sitekey: SITE_KEY,
      theme: "auto",
      appearance: "interaction-only",
      "response-field-name": "cf-turnstile-response",
    })
    return () => window.turnstile?.remove(id)
  }, [ready])
  if (!SITE_KEY) return null
  return (
    <>
      <Script
        src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
        strategy="afterInteractive"
        onReady={() => setReady(true)}
      />
      <div ref={box} />
    </>
  )
}
