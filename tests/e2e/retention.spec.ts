import { expect, test } from "./fixtures"
import { once } from "./helpers"

// Ticket 61 (FR-051): the retention job's route runs only for the scheduler's secret. The e2e server has no
// CRON_SECRET, so every request is refused, and nothing is purged.
test("the retention route refuses a request without the scheduler's secret", async ({
  request,
}, info) => {
  once(info)
  for (const authorization of [undefined, "Bearer ", "Bearer guess", "Basic x"]) {
    const response = await request.get("/api/cron/retention", {
      headers: authorization === undefined ? {} : { authorization },
    })
    expect(response.status(), authorization).toBe(401)
    expect(response.headers()["cache-control"]).toBe("no-store")
    expect(await response.json()).toEqual({ error: "unauthorized" })
  }
})
