/**
 * Where a project competitor can be looked at, as plain links. None carries `run`: the gap and
 * research pages show their price and wait for a press.
 */
export interface CompetitorLinks {
  research: string;
  keywordGap: string;
  linkGap: string;
}

const withQuery = (path: string, params: Record<string, string>) => `${path}?${new URLSearchParams(params).toString()}`;

/** The research, keyword gap and link gap pages for one competitor of `own`, the project's domain. */
export function competitorLinks(own: string, competitor: string): CompetitorLinks {
  return {
    research: withQuery("/domains", { q: competitor }),
    keywordGap: withQuery("/domains/gap", { q: own, vs: competitor }),
    linkGap: withQuery("/backlinks/gap", { q: own, vs: competitor }),
  };
}

/** What the page says about the list as a whole. Pure. */
export function competitorsSentence(count: number, teardowns: number): string {
  if (!count) return "No competitors yet. Add the sites you want to be measured against.";
  const list = count === 1 ? "You track one competitor" : `You track ${count} competitors`;
  if (!teardowns) return `${list}. Rankings, AI answers and the gap tools all compare against this list.`;
  return `${list}, and ${teardowns === 1 ? "one has" : `${teardowns} have`} a saved teardown.`;
}
