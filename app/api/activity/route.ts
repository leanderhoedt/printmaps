import { isActivity, recordEvent, reportTileFailure, type Dimension } from "@/lib/activity"
import { appDb } from "@/lib/db/pool"

// Ticket 44 (FR-033; J7): the browser's activity beacon (`navigator.sendBeacon`), same-origin only. It reads an event
// and its dimension from a tiny JSON body and nothing else: no cookie is read or set, and the request's address,
// headers and referrer are not stored. Anything off the list is ignored. Always 204, so the answer says nothing.
// There is no per-address limit (it would mean keeping addresses): counts are indicative, and when the app's database
// pool has requests waiting, beacons are dropped so a flood of them cannot starve nominations, claims or the admin
// guard. A rate rule at the edge is ticket 64's.
const SKIP = new Response(null, { status: 204 })

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin") return SKIP.clone()
  if (Number(request.headers.get("content-length") ?? "201") > 200) return SKIP.clone()
  const db = appDb()
  if (db.waitingCount > 0) return SKIP.clone() // ponytail: drop counts under pressure, never queue them
  try {
    const { event, dimension } = JSON.parse(await request.text()) as {
      event?: unknown
      dimension?: unknown
    }
    if (isActivity(event, dimension)) {
      await recordEvent(db, event, String(dimension ?? "") as never)
      if (event === "map_tiles_failed")
        reportTileFailure(dimension as Dimension<"map_tiles_failed">)
    }
  } catch {
    // not JSON: ignored
  }
  return SKIP.clone()
}
