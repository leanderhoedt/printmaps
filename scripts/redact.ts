// One rule for the operator scripts' error messages (ADR-0008): a driver error can hold the connection string, so the
// URL, and its password on its own, are replaced by the variable's name before anything is printed.
export function redact(message: string, url: string | undefined, name: string) {
  if (!url) return message
  let out = message.replaceAll(url, `<${name}>`)
  try {
    const { password } = new URL(url)
    // A real password is long and random; a short local one ("postgres") would also hide ordinary words.
    if (password.length >= 12)
      out = out
        .replaceAll(password, "<password>")
        .replaceAll(decodeURIComponent(password), "<password>")
  } catch {
    // Not a URL: nothing more to hide.
  }
  return out
}
