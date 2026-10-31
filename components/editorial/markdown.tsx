import { lexer, type Token, type Tokens } from "marked"
import Link from "next/link"
import type { ReactNode } from "react"

import { SystemPage } from "@/components/brand/system-page"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { safeExternalUrl } from "@/lib/external-link"
import { messages } from "@/lib/messages"

/*
 * Editorial pages from Markdown in content/pages (ticket 17, FR-043). marked's lexer turns the file into tokens, and
 * each token becomes a brand-styled element: no HTML string is ever injected. Markdown outside the editorial format
 * (raw HTML, images, code blocks, quotes, rules, nested or multi-paragraph list items, unsafe links, formatting in a
 * heading or the lede) throws, so `next build` fails instead of a page silently losing text. A heading may end with
 * `{#id}` to fix its anchor (the footer links to /methodology#corrections). lib/editorial.ts reads the files.
 */
export type EditorialPage = { title: string; lede: string; body: Token[] }

const unsupported = (token: Token, where: string) =>
  new Error(`${where}: "${token.type}" is not part of the editorial Markdown format: ${token.raw}`)

/** Plain text of a heading or paragraph whose inline tokens are text only. */
function plain(token: Tokens.Heading | Tokens.Paragraph, where: string) {
  for (const t of token.tokens)
    if (t.type !== "text" && t.type !== "escape") throw unsupported(t, where)
  return token.tokens.map((t) => (t as Tokens.Text | Tokens.Escape).text).join("") // `\#` becomes `#`
}

/** Parses a page: the `#` heading is the title, the first paragraph the lede, the rest the body. */
export function parseEditorialPage(markdown: string, where: string): EditorialPage {
  const [title, lede, ...body] = lexer(markdown).filter((t) => t.type !== "space")
  if (
    title?.type !== "heading" ||
    (title as Tokens.Heading).depth !== 1 ||
    lede?.type !== "paragraph"
  )
    throw new Error(`${where} must start with a # title and a lede paragraph`)
  return {
    title: plain(title as Tokens.Heading, where),
    lede: plain(lede as Tokens.Paragraph, where),
    body,
  }
}

const anchor = (text: string) => {
  const fixed = /\s*\{#([a-z0-9-]+)\}\s*$/.exec(text)
  return fixed
    ? { id: fixed[1]!, text: text.slice(0, fixed.index) }
    : {
        id: text
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, ""),
        text,
      }
}

/** A section heading of an editorial page (also the press kit's file section). */
export const sectionHeading = "t-h2 mt-14 scroll-mt-28"

// Body links: link colour and an underline, as atlas.css draws `a` (COMPONENT-STATES §1 text link: 2px on hover).
const link = "text-link underline underline-offset-3 hover:decoration-2"
// A site path or a fragment; `//host` and `/\host` lead off-site, so they are not internal.
const internal = (href: string) => /^(\/(?![/\\])|#)/.test(href)

function Inline({ tokens }: { tokens: Token[] }): ReactNode {
  return tokens.map((token, i) => {
    switch (token.type) {
      case "strong":
        return (
          <strong key={i} className="font-semibold">
            <Inline tokens={(token as Tokens.Strong).tokens} />
          </strong>
        )
      case "em":
        return (
          <em key={i}>
            <Inline tokens={(token as Tokens.Em).tokens} />
          </em>
        )
      case "codespan":
        return (
          <code key={i} className="font-mono text-(length:--fs-small)">
            {(token as Tokens.Codespan).text}
          </code>
        )
      case "link": {
        const { href, tokens: children } = token as Tokens.Link
        if (internal(href))
          return (
            <Link key={i} href={href} className={link}>
              <Inline tokens={children} />
            </Link>
          )
        const external = safeExternalUrl(href)
        if (!external) throw unsupported(token, "link")
        return (
          <a key={i} href={external} target="_blank" rel="noopener noreferrer" className={link}>
            <Inline tokens={children} />
            <span className="sr-only"> {messages.chrome.opensInNewTab}</span>
          </a>
        )
      }
      case "br":
        return <br key={i} />
      case "text": {
        const text = token as Tokens.Text
        return text.tokens ? <Inline key={i} tokens={text.tokens} /> : text.text
      }
      case "escape":
        return (token as Tokens.Escape).text
      default:
        throw unsupported(token, "inline")
    }
  })
}

function Block({ token }: { token: Token }): ReactNode {
  switch (token.type) {
    case "heading": {
      const heading = token as Tokens.Heading
      const { id, text } = anchor(plain(heading, "heading"))
      const Heading = heading.depth <= 2 ? "h2" : "h3"
      return (
        <Heading id={id} className={Heading === "h2" ? sectionHeading : "t-h3 mt-8 scroll-mt-28"}>
          {text}
        </Heading>
      )
    }
    case "paragraph":
      return (
        <p className="mt-4">
          <Inline tokens={(token as Tokens.Paragraph).tokens} />
        </p>
      )
    case "list": {
      const list = token as Tokens.List
      const List = list.ordered ? "ol" : "ul"
      return (
        <List className={`mt-4 grid gap-2 pl-6 ${list.ordered ? "list-decimal" : "list-disc"}`}>
          {list.items.map((item, i) => {
            // One line of text per item: a nested list or a second paragraph throws.
            const [only, ...rest] = item.tokens
            if (only?.type !== "text" || rest.length) throw unsupported(item, "list item")
            return (
              <li key={i}>
                <Inline tokens={(only as Tokens.Text).tokens ?? [only]} />
              </li>
            )
          })}
        </List>
      )
    }
    case "table": {
      const table = token as Tokens.Table
      return (
        <Table className="mt-6">
          <TableHeader>
            <TableRow>
              {table.header.map((cell, i) => (
                <TableHead key={i}>
                  <Inline tokens={cell.tokens} />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {table.rows.map((row, r) => (
              <TableRow key={r}>
                {row.map((cell, c) => (
                  <TableCell key={c} className={c === 0 ? "font-medium" : "text-muted-foreground"}>
                    <Inline tokens={cell.tokens} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )
    }
    default:
      throw unsupported(token, "block")
  }
}

/** The body of an editorial page, in reading width. */
export function MarkdownBody({ tokens }: { tokens: Token[] }) {
  return (
    <div className="max-w-reading">
      {tokens.map((token, i) => (
        <Block key={i} token={token} />
      ))}
    </div>
  )
}

/** An editorial page in the system-page layout: eyebrow, title, lede, then the Markdown body (COPY §1 voice). */
export function EditorialArticle({ eyebrow, page }: { eyebrow: string; page: EditorialPage }) {
  return (
    <SystemPage eyebrow={eyebrow} title={page.title} lede={page.lede}>
      <MarkdownBody tokens={page.body} />
    </SystemPage>
  )
}
