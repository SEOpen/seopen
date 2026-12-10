/**
 * App pages that moved, and where each one is now. next.config.ts turns every entry into a redirect,
 * so a bookmark, an alert email or an agent's link to the old address still opens the page. A
 * redirect keeps the query string. That is safe for `?run=1`: the page it lands on still asks
 * whether the request came from SEOpen itself before it spends (src/lib/run-request.ts).
 *
 * `source` uses Next's path syntax; `:path*` carries whatever followed. Add to this list when a page
 * moves, and never reuse an old address for something else. It imports nothing, so the config can read it.
 */
export const MOVED_ROUTES: readonly { source: string; destination: string }[] = [
  // Indexing left Search Console for its own section.
  { source: "/gsc/indexing", destination: "/indexing" },
  { source: "/gsc/inspect", destination: "/indexing/inspect" },
  { source: "/gsc/sitemaps", destination: "/indexing/sitemaps" },
  // Analytics was named after one of its four sources.
  { source: "/ga4", destination: "/analytics" },
  // Content briefs and Page refresh have their own section.
  { source: "/keywords/briefs", destination: "/content/briefs" },
  { source: "/keywords/briefs/:path*", destination: "/content/briefs/:path*" },
  { source: "/fixes/refresh", destination: "/content/refresh" },
  // Teardowns sit with the competitors they are about.
  { source: "/domains/teardowns", destination: "/competitors/teardowns" },
  { source: "/domains/teardowns/:path*", destination: "/competitors/teardowns/:path*" },
  // Renamed for what the page says.
  { source: "/backlinks/toxic", destination: "/backlinks/review" },
  { source: "/backlinks/toxic/:path*", destination: "/backlinks/review/:path*" },
  { source: "/rank/cannibalization", destination: "/rank/competing-pages" },
];
