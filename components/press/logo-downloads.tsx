import { DownloadIcon } from "lucide-react"
import Image from "next/image"

import { sectionHeading } from "@/components/editorial/markdown"
import { Button } from "@/components/ui/button"
import { messages } from "@/lib/messages"
import { LOGO_FILES, type LogoFile } from "@/lib/press"
import { panel } from "@/lib/surface"
import { cn } from "@/lib/utils"

/*
 * The press kit's logo files (ticket 46, FR-044): one card per logo, shown on the ground its files are drawn for, in
 * either theme (DESIGN-TOKENS §6 logo grounds, D-041), with a download link per file. The files are served as they
 * are, so they are not optimised.
 */
const m = messages.press

const fileLabel = ({ label, width, height }: LogoFile) =>
  m.formats[label].replace("{width}", String(width)).replace("{height}", String(height))

export function LogoDownloads() {
  return (
    <section aria-labelledby="logo-files">
      <h2 id="logo-files" className={sectionHeading}>
        {m.filesTitle}
      </h2>
      <p className="mt-4 max-w-reading">{m.filesLede}</p>
      <ul className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
        {LOGO_FILES.map((entry) => {
          const { title, use } = m.files[entry.key]
          return (
            <li key={entry.key} className={cn(panel, "overflow-hidden")}>
              <div
                className={cn(
                  "grid h-40 place-items-center p-6",
                  entry.ground === "ink" ? "bg-logo-ground-ink" : "bg-logo-ground",
                )}
              >
                <Image {...entry.preview} alt="" unoptimized className="h-auto max-w-full" />
              </div>
              <div className="grid gap-3 p-5">
                <h3 className="t-h3">{title}</h3>
                <p className="text-(length:--fs-small) text-muted-foreground">{use}</p>
                <div className="flex flex-wrap gap-2">
                  {entry.files.map((file) => (
                    <Button key={file.href} asChild variant="outline" size="sm">
                      <a href={file.href} download>
                        <DownloadIcon aria-hidden="true" />
                        {m.download} {fileLabel(file)}
                        <span className="sr-only"> ({title})</span>
                      </a>
                    </Button>
                  ))}
                </div>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
