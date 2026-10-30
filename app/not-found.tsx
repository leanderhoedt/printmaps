import { SystemPage } from "@/components/brand/system-page"

// The one 404 page for unknown, unpublished and suppressed URLs alike (FR-019). Copy from the approved validation set
// (docs/brand/validation/profile/gone.html, D-025; COPY §13); its search form and Explore link join with /explore
// (ticket 08).
export default function NotFound() {
  return (
    <SystemPage
      eyebrow="404 · Page not available"
      title="This page isn’t available."
      lede="The link may be wrong, or the page may have moved."
    />
  )
}
