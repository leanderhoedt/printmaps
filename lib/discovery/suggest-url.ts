// The search box's suggestion request (ticket 19; geo-expansion ticket 03): the text, and the page's searched place and
// map view, from which the server takes the search's country (a bare postal code on a view of Belgium suggests
// Brussels first). No imports: the client bundle carries only this.
export function suggestUrl(query: string, pageSearch: string): string {
  const page = new URLSearchParams(pageSearch)
  const params = new URLSearchParams({ q: query })
  for (const key of ["place", "bbox"]) {
    const value = page.get(key)
    if (value) params.set(key, value)
  }
  return `/api/search/suggest?${params}`
}
