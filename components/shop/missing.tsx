import type { ReactNode } from "react"

import { messages } from "@/lib/messages"

/** Missing data is stated, never inferred (FR-015, COPY §7). Defaults to "Not provided". */
export function Missing({ children = messages.profile.notProvided }: { children?: ReactNode }) {
  return <span className="text-muted-foreground italic">{children}</span>
}
