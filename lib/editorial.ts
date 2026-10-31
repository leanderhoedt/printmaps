import "server-only"

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { parseEditorialPage } from "@/components/editorial/markdown"

/** Reads content/pages/<name>.md (ticket 17). Pages call it at module scope, so a bad file fails `next build`. */
export const readEditorialPage = (name: string) =>
  parseEditorialPage(
    readFileSync(join(process.cwd(), "content/pages", `${name}.md`), "utf8"),
    `content/pages/${name}.md`,
  )
