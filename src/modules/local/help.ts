// Pure, with no imports, so the client tables can say the same words as the figures.

/**
 * What each Local SEO measure means, in the words of the code that works it out (metrics.ts): a
 * check searches Google Maps from every point of the grid and reads the top 20 listings at each.
 * Said behind the help button beside the number, so no page needs a paragraph of definitions.
 */
export const LOCAL_HELP = {
  rank: "Your listing's average rank on Google Maps over the grid points where it appears in the top 20. A point where it doesn't appear isn't counted, so read it beside Found.",
  top3: "The grid points where your listing ranks 1 to 3, out of the points Google Maps answered.",
  found: "The grid points where your listing appears in the top 20, out of the points Google Maps answered. A point whose search failed is counted apart and never as not found.",
} as const;
