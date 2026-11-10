"use client"

import * as React from "react"

import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import { Label } from "@/components/ui/label"

/* Client island: the search combobox's suggestion list, open, as Explore shows it (ticket 19). Static options. */
export function CommandDemo() {
  const [chosen, setChosen] = React.useState("")
  return (
    <div className="grid max-w-reading gap-2">
      <Label htmlFor="ds-command">Shop name, city or postal code</Label>
      <Command shouldFilter={false} loop value={chosen} onValueChange={setChosen}>
        <CommandInput id="ds-command" value="Gen" search="Gen" readOnly expanded />
        <CommandList label="Suggestions" className="mt-1">
          <CommandGroup heading="Places">
            <CommandItem value="ghent">
              <span className="flex-1">Ghent</span>
              <span className="t-label text-muted-foreground">Place</span>
            </CommandItem>
            <CommandItem value="genk">
              <span className="flex-1">Genk</span>
              <span className="t-label text-muted-foreground">Place</span>
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading="Specialties">
            <CommandItem value="die_cutting">
              <span className="flex-1">Die cutting</span>
              <span className="t-label text-muted-foreground">Specialty</span>
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    </div>
  )
}
