"use client"

import { ThemeProvider as NextThemesProvider } from "next-themes"

/*
 * Theme switching (ADR-0006). next-themes writes data-theme="light|dark" on <html> before first paint;
 * app/tokens.css reads it, and falls back to the system preference when JavaScript is off.
 */
export function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return <NextThemesProvider {...props}>{children}</NextThemesProvider>
}
