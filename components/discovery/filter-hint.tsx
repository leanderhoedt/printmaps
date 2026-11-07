import { around, messages } from "@/lib/messages"

const m = messages.explore.filters

/** COPY §5 "AND/OR hint": "Any selected process · all selected groups must match". */
export function FilterHint({ className }: { className?: string }) {
  const [before, rest] = around(m.hint, "process")
  const [middle, after] = around(rest, "all")
  return (
    <p className={className}>
      {before}
      <b>{m.hintProcess}</b>
      {middle}
      <b>{m.hintAll}</b>
      {after}
    </p>
  )
}
