// Pure, with no imports, so the client tables can say the same words as the figures.

/**
 * What each measure means, in the words of the code that works it out (metrics.ts). Said behind the
 * help button beside the number, on every Rankings page, so no page needs a card of definitions.
 */
export const RANK_HELP = {
  visibility: "The share of clicks your positions would get, where 100% means ranking #1 for every keyword and 0% means ranking for none. Each keyword counts the same, however often it's searched.",
  position: "The average position of the keywords where your site shows up in the results checked. A keyword it doesn't show up for isn't counted, so adding keywords you don't rank for leaves this alone.",
  pageOne: "How many of your tracked keywords rank in the top 10 results, which is the first page of Google.",
  traffic: "The visits a month these positions would bring: how often each keyword is searched, times the share of searchers who usually click a result at that position. A keyword with no search volume on record adds nothing.",
  shareOfVoice: "Your share of all the clicks on the first two pages of Google for these keywords. Each keyword is weighted by how often it's searched, or equally when none has a search volume.",
  features: "The extras on a results page beyond the usual links, like People also ask, videos or a map. A marked one is a feature your site appears in.",
  aiOverview: "Whether Google showed an AI Overview for this keyword on the latest check that recorded them, and whether it cited your site.",
  /** The chips beside a position in the Rankings table. */
  positionChips: "Where your site ranks for this keyword on the latest check. Not confirmed: Google's results left the keyword out on every look, so this is its last known position. Weekly: the latest check didn't look this deep, so the position is from the deeper weekly check. Not found: no look found it, but Search Console has it within the results checked.",
} as const;
