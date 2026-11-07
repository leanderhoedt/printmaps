import * as React from "react"
import { cn } from "cn"

/*
 * shadcn/ui Table, restyled to the brand's .cap-table (atlas.css §17): mono 12px uppercase column heads over an ink rule,
 * hairline row rules, wrapped cells. No hooks, so it stays a Server Component. Stacked phone layout comes with the capability table.
 * A table that can scroll sideways must sit in a focusable, named region (role="region", aria-label, tabIndex={0}): axe scrollable-region-focusable.
 */

function Table({
  className,
  scrollLabel,
  ...props
}: React.ComponentProps<"table"> & {
  /** For a table that can scroll sideways: its container becomes that focusable, named region (ticket 44). */
  scrollLabel?: string
}) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
      {...(scrollLabel && { role: "region", "aria-label": scrollLabel, tabIndex: 0 })}
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-(length:--fs-small)", className)}
        {...props}
      />
    </div>
  )
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b [&_tr]:border-ink", className)}
      {...props}
    />
  )
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  )
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn("border-t border-ink bg-muted font-medium [&>tr]:last:border-b-0", className)}
      {...props}
    />
  )
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b border-line t-fade hover:bg-muted has-aria-expanded:bg-muted data-[state=selected]:bg-panel-2",
        className,
      )}
      {...props}
    />
  )
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "t-label h-auto pr-3 pb-2.5 text-left align-bottom whitespace-nowrap text-muted-foreground [&:has([role=checkbox])]:pr-0",
        className,
      )}
      {...props}
    />
  )
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn("py-3.5 pr-3 align-middle [&:has([role=checkbox])]:pr-0", className)}
      {...props}
    />
  )
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption data-slot="table-caption" className={cn("t-caption mt-4", className)} {...props} />
  )
}

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption }
