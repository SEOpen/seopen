import { notFound } from "next/navigation";
import { NoProject } from "@/components/require-project";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { isStalePosting, POSTING_NEVER_FINISHED } from "@/lib/check-failure";
import { plainCheckReason, plainLocalFailure } from "@/lib/dataforseo/failure-copy";
import { formatDateTime } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { BusinessTop, KeywordPicker, loadBusinessPage, queryId, resultsHref } from "@/modules/local/business-page";
import { HistoryTable, type HistoryRow } from "@/modules/local/components/tables";
import { gridLabel } from "@/modules/local/grid";
import { avgRank, EMPTY_STATS, foundLabel, top3Share } from "@/modules/local/metrics";

export const metadata = { title: "Local SEO history" };

/** Every check of a business, newest first. Opening one shows it on the Results map. */
export default async function LocalHistoryPage({ params, searchParams }: PageProps<"/local/[businessId]/history">) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const page = await loadBusinessPage(project, (await params).businessId);
  if (!page) notFound();
  const { business, keywords, checks, shown, stats, showUsd, timeZone } = page;
  const sp = await searchParams;
  // The same `?k=` and `?check=` the map reads, so coming here from Results keeps its keyword and marks its check.
  const keyword = keywords.find((k) => k.id === queryId(sp.k)) ?? keywords[0] ?? null;
  const current = shown.find((c) => c.id === queryId(sp.check)) ?? shown[0] ?? null;

  const rows: HistoryRow[] = checks.map((c) => {
    const s = keyword ? (stats.get(`${c.id}:${keyword.id}`) ?? EMPTY_STATS) : EMPTY_STATS;
    const usable = c.status === "done" || (c.status === "pending" && c.tasksDone > 0);
    const avg = avgRank(s);
    const stuck = isStalePosting(c);
    const reason = showUsd ? c.error : plainCheckReason(c.error) ?? (c.error === POSTING_NEVER_FINISHED ? plainLocalFailure(c.error) : null);
    return {
      id: c.id,
      at: (c.finishedAt ?? c.createdAt).toISOString(),
      when: formatDateTime(c.finishedAt ?? c.createdAt, timeZone),
      // The newest check with results is the map's default, so its link names no check.
      href: usable ? resultsHref(business.id, { k: keyword?.id, check: c.id !== shown[0]?.id ? c.id : null }) : null,
      current: c.id === current?.id,
      note: `${c.kind === "scheduled" ? "scheduled" : "manual"}${stuck ? " · didn't start" : c.status === "failed" ? ` · failed${reason ? `: ${reason}` : ""}` : c.status !== "done" ? " · running" : ""}`,
      grid: gridLabel(c.gridSize, c.radiusMiles),
      avgRank: avg == null ? null : Math.round(avg * 10) / 10,
      top3: s.answered ? top3Share(s) : null,
      found: s.total ? foundLabel(s) : "–",
      ...(showUsd ? { costUsd: c.costUsd } : {}),
    };
  });

  return (
    <>
      <BusinessTop page={page} resultsBelow={false} />
      {!checks.length ? (
        <EmptyState
          title="No checks yet"
          description={keywords.length ? "Every check is kept and listed here, so you can put an older one back on the map. Check now runs the first." : "Every check is kept and listed here. Add keywords on the Keywords tab, then run the first check."}
        />
      ) : (
        <Section title="Checks" description={`Every check is kept. Open one to show it on the Results map${keyword ? `. Figures are for “${keyword.keyword}”` : ""}.`} className="mt-0">
          {keywords.length > 1 && <KeywordPicker keywords={keywords} current={keyword?.id} href={(k) => `/local/${business.id}/history?k=${k}`} />}
          <HistoryTable rows={rows} businessId={business.id} showUsd={showUsd} />
        </Section>
      )}
    </>
  );
}
