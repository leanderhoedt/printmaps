import type { ReactNode } from "react"

/** Missing data is stated, never inferred (FR-015, COPY §7). Defaults to "Not provided". */
export function Missing({ children = "Not provided" }: { children?: ReactNode }) {
  return <span className="text-muted-foreground italic">{children}</span>
}
