"use client"

import * as React from "react"
import { Command as CommandPrimitive, useCommandState } from "cmdk"
import { cn } from "cn"

import { fieldControl } from "@/lib/field-control"

/*
 * shadcn/ui Command (cmdk), added with the pinned CLI and restyled to the brand (ticket 19): the input is the brand's
 * field box (lib/field-control.ts), the list a popover panel (1px ink border, card radius, --e-1), options at least 44px
 * tall on touch screens, the active one marked by the accent fill and a left rule, never colour alone. The dialog and the
 * input group of the registry version are left out: the atlas uses the combobox inline only.
 * The input is the atlas's own (ticket 19 review): cmdk's always says aria-expanded="true", takes over the id and is
 * named by a visually hidden label. This one is a plain input a visible <Label htmlFor> names, with role="combobox",
 * aria-expanded as its owner says, aria-controls pointing at the list, and aria-activedescendant at its active option
 * while the list is shown. cmdk's input stays in the page, hidden, only to carry the text into cmdk's state, so
 * typing makes the first option the active one again. Home and End move the caret, and Ctrl+J/K/N/P stay the
 * browser's (no vim bindings).
 */
const ListId = React.createContext<{ id?: string; set: (id?: string) => void }>({ set: () => {} })

function Command({
  className,
  children,
  vimBindings = false,
  ...props
}: React.ComponentProps<typeof CommandPrimitive>) {
  const [id, set] = React.useState<string>()
  const list = React.useMemo(() => ({ id, set }), [id])
  return (
    <CommandPrimitive
      data-slot="command"
      vimBindings={vimBindings}
      className={cn("relative flex flex-col text-foreground", className)}
      {...props}
    >
      <ListId value={list}>{children}</ListId>
    </CommandPrimitive>
  )
}

/** The combobox's text box; `expanded`: whether its list is shown; `search`: the text typed, for cmdk. */
function CommandInput({
  className,
  expanded,
  search,
  onKeyDown,
  ...props
}: React.ComponentProps<"input"> & { expanded: boolean; search: string }) {
  const list = React.use(ListId)
  const active = useCommandState((state) => state.selectedItemId)
  return (
    <>
      <input
        data-slot="command-input"
        type="text"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={list.id}
        aria-activedescendant={expanded ? active : undefined}
        autoComplete="off"
        className={cn(fieldControl(), "py-3 placeholder:text-muted-foreground", className)}
        onKeyDown={(event) => {
          if (event.key === "Home" || event.key === "End") event.stopPropagation()
          onKeyDown?.(event)
        }}
        {...props}
      />
      <CommandPrimitive.Input value={search} hidden readOnly tabIndex={-1} />
    </>
  )
}

function CommandList({
  className,
  ref,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.List>) {
  const { set } = React.use(ListId)
  // cmdk sets the list's id itself: the input reads it from here.
  const listRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (node) set(node.id) // cmdk composes a new ref each render: a null in between is no unmount
      if (typeof ref === "function") ref(node)
      else if (ref) ref.current = node
    },
    [set, ref],
  )
  return (
    <CommandPrimitive.List
      ref={listRef}
      data-slot="command-list"
      className={cn(
        "max-h-80 scroll-py-1 overflow-x-hidden overflow-y-auto rounded-lg border border-ink bg-popover p-1 text-(length:--fs-small) text-popover-foreground shadow-e1 outline-none",
        className,
      )}
      {...props}
    />
  )
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className={cn("px-3 py-4 text-muted-foreground", className)}
      {...props}
    />
  )
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "overflow-hidden p-1 **:[[cmdk-group-heading]]:t-label **:[[cmdk-group-heading]]:px-2 **:[[cmdk-group-heading]]:py-1.5 **:[[cmdk-group-heading]]:text-muted-foreground",
        className,
      )}
      {...props}
    />
  )
}

function CommandItem({ className, ...props }: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "relative flex min-h-10 cursor-default items-center gap-2 rounded-sm border-l-2 border-transparent px-2 py-1.5 outline-hidden select-none pointer-coarse:min-h-11 data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-selected:border-ink data-selected:bg-accent data-selected:text-accent-foreground",
        className,
      )}
      {...props}
    />
  )
}

export { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem }
