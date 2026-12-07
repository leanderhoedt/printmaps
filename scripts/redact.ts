// One rule for the operator scripts' error messages (ADR-0008): a driver error can hold the connection string, so the
// URL, its host and its password on their own, are replaced by the variable's name before anything is printed.
export function redact(message: string, url: string | undefined, name: string) {
  if (!url) return message
  let out = message.replaceAll(url, `<${name}>`)
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return out // not a URL: nothing more to hide
  }
  // A hosted database's name says which project it is: hidden too. A short local one (127.0.0.1) stays readable.
  if (parsed.hostname.length >= 12) out = out.replaceAll(parsed.hostname, "<host>")
  const password = parsed.password
  // A real password is long and random; a short local one ("postgres") would also hide ordinary words.
  if (password.length < 12) return out
  out = out.replaceAll(password, "<password>")
  try {
    out = out.replaceAll(decodeURIComponent(password), "<password>")
  } catch {
    // A malformed escape: the raw form above is already hidden.
  }
  return out
}
