import { renderToStaticMarkup } from "react-dom/server"
import { afterEach, describe, expect, it, vi } from "vitest"

// Ticket 60 (FR-002): /contact shows the configured address as a mail link (read when the page module loads, as the
// build inlines it), and without one says it comes before launch.
const env = { ...process.env }
afterEach(() => {
  process.env = { ...env }
  vi.resetModules()
})
const render = async () => {
  const { default: ContactPage } = await import("../../app/contact/page")
  return renderToStaticMarkup(<ContactPage />)
}

describe("/contact", () => {
  it("shows the configured address as a mail link", async () => {
    process.env.CONTACT_EMAIL = "team@print-shop-atlas.example"
    const html = await render()
    expect(html).toContain('href="mailto:team@print-shop-atlas.example"')
    expect(html).toContain('href="/removal"')
  })

  it("says the address comes before launch when there is none", async () => {
    delete process.env.CONTACT_EMAIL
    expect(await render()).toContain(
      "The contact address is added before the atlas opens to the public.",
    )
  })
})
