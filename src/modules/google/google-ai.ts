import type { ProjectScope } from "@/lib/workspace";
import { gscAiByPage, gscAiImport, gscAiSeries, gscAiTotals, gscAllImpressions, gscDataRange, type AiPageRow, type AiTotals } from "./data";
import { GSC_AI_FIRST_DAY } from "./types";
import { eachDay, maxDate, resolvePeriods, type Compare, type DateRange } from "./windowing";

/**
 * Search Console's clicks and impressions from AI Overviews and AI Mode in Google web search, read
 * from what the sync stored. One view for the AI visibility page and MCP, so both say the same.
 */
export type GoogleAiView =
  /** No Search Console data stored for the project. */
  | { state: "no_search_console" }
  /** Search Console is stored, but the AI figures haven't been read yet (`failed` when the first read failed). */
  | { state: "not_read"; failed: string | null }
  | {
      state: "ready";
      /** The first day covered: Google's first day of AI figures, or the first stored Search Console day if later. */
      firstDay: string;
      /** The last day read: a day up to it with no row had no AI impressions. */
      checkedThrough: string;
      current: DateRange;
      /** Null when the period before isn't all after Google's first day of AI data, or isn't stored. */
      previous: DateRange | null;
      totals: AiTotals;
      previousTotals: AiTotals | null;
      /** AI impressions as a share of all the site's Google web impressions over the same days (0 to 1), or null with none. */
      share: number | null;
      previousShare: number | null;
      /** Every day of the period, 0 on days with no AI impressions. */
      series: { date: string; clicks: number; impressions: number }[];
      previousSeries: { date: string; clicks: number; impressions: number }[] | null;
      pages: AiPageRow[];
      /** The newest read failed: these are the figures read before it. */
      failed: string | null;
    };

/**
 * The days the AI figures cover: from Google's first day of them (or the first stored Search
 * Console day, if later) to the last day read and stored. Null with nothing to show.
 */
export function aiDataRange(searchConsole: { first: string; last: string } | null, checkedThrough: string | null): { first: string; last: string } | null {
  if (!searchConsole || !checkedThrough) return null;
  const first = maxDate(GSC_AI_FIRST_DAY, searchConsole.first);
  const last = checkedThrough < searchConsole.last ? checkedThrough : searchConsole.last;
  return first <= last ? { first, last } : null;
}

/**
 * The last `days` days of AI figures, and what they're compared with. The compare period must lie
 * wholly inside the covered days: one reaching back before Google had AI figures would read as a
 * jump from nothing.
 */
export function aiPeriods(range: { first: string; last: string }, days: number, compare: Compare = "prev"): { current: DateRange; previous: DateRange | null } {
  const p = resolvePeriods(range.last, days, compare);
  return {
    current: { start: maxDate(p.current.start, range.first), end: p.current.end },
    previous: p.previous && p.previous.start >= range.first ? p.previous : null,
  };
}

const share = (part: number, whole: number) => (whole ? part / whole : null);

function filled(range: DateRange, rows: { date: string; clicks: number; impressions: number }[]) {
  const byDay = new Map(rows.map((r) => [r.date, r]));
  return eachDay(range).map((date) => ({ date, clicks: byDay.get(date)?.clicks ?? 0, impressions: byDay.get(date)?.impressions ?? 0 }));
}

/** `totalsOnly` skips the daily series and the pages, for a caller that shows the totals alone. */
export async function googleAiView(scope: ProjectScope, opts: { days?: number; compare?: Compare; contains?: string; limit?: number; totalsOnly?: boolean } = {}): Promise<GoogleAiView> {
  const [searchConsole, read] = await Promise.all([gscDataRange(scope), gscAiImport(scope)]);
  if (!searchConsole) return { state: "no_search_console" };
  const failed = read && (read.status === "error" || read.status === "quota") ? read.message : null;
  const range = aiDataRange(searchConsole, read?.checkedThrough ?? null);
  if (!range) return { state: "not_read", failed };
  const { current, previous } = aiPeriods(range, opts.days ?? 28, opts.compare ?? "prev");
  const [totals, previousTotals, all, previousAll, series, previousSeries, pages] = await Promise.all([
    gscAiTotals(scope, current),
    previous ? gscAiTotals(scope, previous) : null,
    gscAllImpressions(scope, current),
    previous ? gscAllImpressions(scope, previous) : null,
    opts.totalsOnly ? [] : gscAiSeries(scope, current),
    previous && !opts.totalsOnly ? gscAiSeries(scope, previous) : null,
    opts.totalsOnly ? [] : gscAiByPage(scope, current, previous, { contains: opts.contains, limit: opts.limit }),
  ]);
  return {
    state: "ready",
    firstDay: range.first,
    checkedThrough: range.last,
    current,
    previous,
    totals,
    previousTotals,
    share: share(totals.impressions, all),
    previousShare: previousTotals && previousAll != null ? share(previousTotals.impressions, previousAll) : null,
    series: filled(current, series),
    previousSeries: previous && previousSeries ? filled(previous, previousSeries) : null,
    pages,
    failed,
  };
}
