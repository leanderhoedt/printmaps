import { isActivity, recordEvent } from "@/lib/activity"
import { appDb } from "@/lib/db/pool"

// Ticket 44 (FR-033; J7): the browser's activity beacon (`navigator.sendBeacon`), same-origin only. It reads an event
// and its dimension from a tiny JSON body and nothing else: no cookie is read or set, and the request's address,
// headers and referrer are not stored. Anything off the list is ignored. Always 204, so the answer says nothing.
// ponytail: no rate limit; the counts are indicative, and a per-address limit would mean keeping addresses.
export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") !== "same-origin")
    return new Response(null, { status: 204 })
  const body = await request.text()
  if (body.length > 200) return new Response(null, { status: 204 })
  try {
    const { event, dimension } = JSON.parse(body) as { event?: unknown; dimension?: unknown }
    if (isActivity(event, dimension))
      await recordEvent(appDb(), event, String(dimension ?? "") as never)
  } catch {
    // not JSON: ignored
  }
  return new Response(null, { status: 204 })
}
