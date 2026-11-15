import type { Instrumentation } from "next"

// Ticket 66: every server error Next.js captures (rendering, Route Handlers, Server Actions, Proxy) goes through the
// monitoring adapter, redacted: the path without its query, an allow-list of headers, the message without personal
// data or secrets, and the digest that ties it to the user's error page.
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  const { report, redactHeaders, redactPath } = await import("./lib/monitoring")
  report({
    event: "request_error",
    message: error instanceof Error ? error.message.slice(0, 500) : "non-error thrown",
    digest:
      typeof error === "object" && error !== null && "digest" in error
        ? String(error.digest)
        : undefined,
    method: request.method,
    path: redactPath(request.path),
    headers: redactHeaders(request.headers),
    route: context.routePath,
    routeType: context.routeType,
  })
}
