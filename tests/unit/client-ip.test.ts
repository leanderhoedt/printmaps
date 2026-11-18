import { describe, expect, it } from "vitest"

import { clientIp } from "../../lib/abuse"

// Ticket 64, finding F2: the per-client limits key on the address the nearest proxy saw. A client can write any
// x-forwarded-for entries before that one, never the last: an appending proxy adds it, an overwriting one (Vercel)
// leaves only it.
describe("clientIp (F2)", () => {
  it("takes the last x-forwarded-for entry, which a client cannot choose", () => {
    const ip = (value?: string) => clientIp(new Headers(value ? { "x-forwarded-for": value } : {}))
    expect(ip("203.0.113.9")).toBe("203.0.113.9")
    expect(ip("6.6.6.6, 203.0.113.9")).toBe("203.0.113.9")
    expect(ip("6.6.6.6,7.7.7.7 ,  203.0.113.9 ")).toBe("203.0.113.9")
    expect(ip("2001:db8::1")).toBe("2001:db8::1")
    expect(ip()).toBe("unknown")
    expect(ip(" , ")).toBe("unknown")
  })

  it("reads the platform's own header when CLIENT_IP_HEADER names one, and nothing else", () => {
    const env = { CLIENT_IP_HEADER: "cf-connecting-ip" }
    const headers = new Headers({
      "cf-connecting-ip": "198.51.100.7",
      "x-forwarded-for": "6.6.6.6, 172.16.0.1",
    })
    expect(clientIp(headers, env)).toBe("198.51.100.7")
    expect(clientIp(new Headers({ "x-forwarded-for": "6.6.6.6" }), env)).toBe("unknown")
  })
})
