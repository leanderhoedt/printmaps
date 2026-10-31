import type { Metadata } from "next"

import { messages } from "@/lib/messages"

// Ticket 16: the admin shell is never indexed. Every page under it checks the staff session itself (lib/auth/staff.ts);
// Proxy answers first with the status (proxy.ts).
export const metadata: Metadata = {
  title: { default: messages.admin.title, template: `%s · ${messages.admin.title}` },
  robots: { index: false, follow: false },
}

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return children
}
