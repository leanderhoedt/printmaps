/** The rest of a link as hidden form fields, so a form that changes one part keeps the others (sort, filters). */
export function HiddenFields({ fields }: { fields: [string, string][] }) {
  return fields.map(([name, value]) => (
    <input key={`${name}=${value}`} type="hidden" name={name} value={value} />
  ))
}
