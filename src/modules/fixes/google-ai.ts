import { and, between, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { gscAiDaily, gscAiPages, type FixResult } from "@/db/schema";
import { gscAiImport } from "@/modules/google/data";
import { GSC_AI_FIRST_DAY } from "@/modules/google/types";
import { inScope, type ProjectScope } from "@/lib/workspace";
import { isSiteWide } from "./catalog";
import { pageVariants } from "./measure";

/**
 * Search Console's AI Overview and AI Mode impressions and clicks over the same days as a fix's
 * result. Read when a report shows, not stored with the result, so fixes measured before the AI
 * figures were read get them too, and they go with the rest of the project's Search Console data.
 */

export interface AiCounts {
  clicks: number;
  impressions: number;
}

export interface CheckpointAi {
  before: AiCounts;
  after: AiCounts;
  /** "page" for the fixed page, "site" for a fix that reads the whole site. */
  over: "page" | "site";
}

/** What the figures count, wherever they show. */
export const GOOGLE_AI_MEANING =
  "Search Console's impressions and clicks from AI Overviews and AI Mode in Google web search, over the same days. They're part of the Search Console numbers before and after, not added to them. Google gives no position for them.";

type Row = { id: number; code: string; url: string; results: Record<string, FixResult> | null };

const zero = (): AiCounts => ({ clicks: 0, impressions: 0 });

function sumDays(byDay: Map<string, AiCounts> | undefined, from: string, to: string): AiCounts {
  const out = zero();
  for (const [day, n] of byDay ?? []) {
    if (day < from || day > to) continue;
    out.clicks += n.clicks;
    out.impressions += n.impressions;
  }
  return out;
}

/**
 * The AI figures per fix and checkpoint. A checkpoint is left out unless Google has AI figures for
 * all its days (its "before" starts on or after GSC_AI_FIRST_DAY) and the sync has read through
 * its last day, because a day before Google had them, or one not read yet, isn't a day with none.
 */
export async function googleAiFigures(scope: ProjectScope, rows: Row[]): Promise<Map<number, Record<string, CheckpointAi>>> {
  const out = new Map<number, Record<string, CheckpointAi>>();
  const measured = rows.filter((r) => r.results && Object.keys(r.results).length);
  if (!measured.length) return out;
  const read = await gscAiImport(scope);
  const through = read?.checkedThrough;
  if (!through) return out;
  const covered = (r: FixResult) => r.before.from >= GSC_AI_FIRST_DAY && r.after.to <= through;
  const usable = measured.map((f) => ({ ...f, checkpoints: Object.values(f.results!).filter(covered) })).filter((f) => f.checkpoints.length);
  if (!usable.length) return out;

  const from = usable.flatMap((f) => f.checkpoints.map((c) => c.before.from)).sort()[0];
  const to = usable.flatMap((f) => f.checkpoints.map((c) => c.after.to)).sort().at(-1)!;
  const paged = usable.filter((f) => !isSiteWide(f.code));
  const variants = new Map(paged.map((f) => [f.id, pageVariants(f.url)]));
  const counts = { clicks: sql<number>`sum(${gscAiPages.clicks})::int`, impressions: sql<number>`sum(${gscAiPages.impressions})::int` };
  const [pageRows, siteRows] = await Promise.all([
    paged.length
      ? db
          .select({ date: sql<string>`${gscAiPages.date}::text`, page: gscAiPages.page, ...counts })
          .from(gscAiPages)
          .where(and(inScope(gscAiPages, scope), between(gscAiPages.date, from, to), inArray(gscAiPages.page, [...new Set([...variants.values()].flat())])))
          .groupBy(gscAiPages.date, gscAiPages.page)
      : [],
    paged.length < usable.length
      ? db
          .select({ date: sql<string>`${gscAiDaily.date}::text`, clicks: gscAiDaily.clicks, impressions: gscAiDaily.impressions })
          .from(gscAiDaily)
          .where(and(inScope(gscAiDaily, scope), between(gscAiDaily.date, from, to)))
      : [],
  ]);

  const site = new Map(siteRows.map((r) => [r.date, { clicks: r.clicks, impressions: r.impressions }]));
  const pages = new Map<string, Map<string, AiCounts>>();
  for (const r of pageRows) {
    const days = pages.get(r.page) ?? new Map<string, AiCounts>();
    days.set(r.date, { clicks: r.clicks, impressions: r.impressions });
    pages.set(r.page, days);
  }
  for (const f of usable) {
    const wide = isSiteWide(f.code);
    const window = (start: string, end: string) => {
      if (wide) return sumDays(site, start, end);
      const total = zero();
      for (const v of variants.get(f.id) ?? []) {
        const n = sumDays(pages.get(v), start, end);
        total.clicks += n.clicks;
        total.impressions += n.impressions;
      }
      return total;
    };
    out.set(f.id, Object.fromEntries(f.checkpoints.map((c) => [String(c.days), { before: window(c.before.from, c.before.to), after: window(c.after.from, c.after.to), over: wide ? ("site" as const) : ("page" as const) }])));
  }
  return out;
}

/**
 * "14 days before and after: AI Overviews and AI Mode showed it 120 times, then 340, with 2 clicks,
 * then 5." Numbers only, with no claim about the fix; null when they showed it on neither side.
 */
export function googleAiSentence(result: Pick<FixResult, "days">, ai: CheckpointAi): string | null {
  if (!ai.before.impressions && !ai.after.impressions && !ai.before.clicks && !ai.after.clicks) return null;
  const n = (v: number) => v.toLocaleString("en-US");
  const what = ai.over === "site" ? "the site" : "it";
  const times = (v: number) => `${n(v)} ${v === 1 ? "time" : "times"}`;
  return `${result.days} days before and after: Google's AI Overviews and AI Mode showed ${what} ${times(ai.before.impressions)}, then ${n(ai.after.impressions)}, with ${n(ai.before.clicks)} ${ai.before.clicks === 1 ? "click" : "clicks"}, then ${n(ai.after.clicks)}.`;
}
