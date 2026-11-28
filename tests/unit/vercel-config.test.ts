import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

// Owner 2026-11-28 (Hobby for private testing, D-082): vercel.json is the hosting's whole configuration.
const config = JSON.parse(readFileSync(new URL("../../vercel.json", import.meta.url), "utf8"))

describe("vercel.json", () => {
  it("never deploys from a Git push: deployments are made with the CLI only", () => {
    expect(config.git).toEqual({ deploymentEnabled: false })
  })

  it("keeps the functions in Frankfurt, next to the database", () => {
    expect(config.regions).toEqual(["fra1"])
  })

  // FR-051: a fingerprint's period is 24 hours. Hobby allows Cron Jobs once a day only, and its Schedules always start
  // up to 15 minutes late (jitter), so every 30 minutes keeps a fingerprint at most 24 h 45 min, under the hourly Cron
  // Job's 25 h. The route checks CRON_SECRET itself, and Cron Jobs would run it a second time: none are declared.
  it("runs the retention job every 30 minutes through its secret-checked route, and has no Cron Jobs", () => {
    expect(config.crons).toBeUndefined()
    expect(config.schedules).toEqual({
      retention: { schedule: "17,47 * * * *", path: "/api/cron/retention", requestMethod: "GET" },
    })
  })
})
