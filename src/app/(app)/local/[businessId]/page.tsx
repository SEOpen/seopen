import { notFound } from "next/navigation";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { Section } from "@/components/ui/section";
import { noResultsBecause } from "@/lib/check-failure";
import { plainCheckReason } from "@/lib/dataforseo/failure-copy";
import { formatDateTimeZoned, formatNumber } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { localFigures, localSentence, localWaiting, rankDelta, type KeywordReading } from "@/modules/local/brief";
import { BusinessTop, KeywordPicker, loadBusinessPage, queryId, resultsHref, type BusinessPage } from "@/modules/local/business-page";
import { GridMap } from "@/modules/local/components/grid-map";
import { KeywordsTable, type KeywordRow } from "@/modules/local/components/tables";
import { gridLabel } from "@/modules/local/grid";
import { avgRank, competitorsAcrossGrid, EMPTY_STATS, foundLabel, rankChange, top3Share } from "@/modules/local/metrics";
import { loadPoints, previousFor, type LocalKeyword } from "@/modules/local/queries";
import { googleStaticMapFor, staticMapHref } from "@/modules/local/static-map";
import type { LocalCheck } from "@/modules/local/tracker";

export const metadata = { title: "Local SEO results" };

/** Results: the map for one keyword and one check, each keyword's numbers, and who else is on the grid. */
export default async function LocalBusinessPage({ params, searchParams }: PageProps<"/local/[businessId]">) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const page = await loadBusinessPage(project, (await params).businessId);
  if (!page) notFound();
  const { scope, business, ws, timeZone, keywords, checks, active, failure, shown, stats, showUsd } = page;
  const sp = await searchParams;
  const whenZoned = (c: LocalCheck) => formatDateTimeZoned(c.finishedAt ?? c.createdAt, timeZone);
  // The check on screen: the one picked from History, else the newest with results, else the one running.
  const check = shown.find((c) => c.id === queryId(sp.check)) ?? shown[0] ?? active;
  const keyword = keywords.find((k) => k.id === queryId(sp.k)) ?? keywords[0] ?? null;
  // The map is a client component, so a customer's page never receives the vendor's text at all.
  const points = (check && keyword ? await loadPoints(scope, check.id, keyword.id) : []).map((p) => (showUsd ? p : { ...p, error: plainCheckReason(p.error) }));
  const ours = { cid: business.cid, placeId: business.placeId };
  // A link to another keyword keeps the check on screen, unless that is the newest, which needs no naming.
  const keywordHref = (k: number) => resultsHref(business.id, { k, check: check && check.id !== shown[0]?.id ? check.id : null });

  // The sentence and figures describe the check on screen, against the one with results before it.
  const position = check ? shown.findIndex((c) => c.id === check.id) : -1;
  const previous = position >= 0 ? (shown[position + 1] ?? null) : null;
  const previousAt = previous ? (previous.finishedAt ?? previous.createdAt) : null;
  const readings: KeywordReading[] = keywords.map((k) => {
    const prev = check ? previousFor(checks, check, k.id, stats) : null;
    return { cur: (check && stats.get(`${check.id}:${k.id}`)) || EMPTY_STATS, prev: prev ? stats.get(`${prev.id}:${k.id}`) : null };
  });
  const figures = position >= 0 ? localFigures({ rows: readings, previousAt, timeZone }) : [];

  return (
    <>
      <BusinessTop page={page} />

      {!keywords.length ? (
        <EmptyState
          title="Add the searches you want to win"
          description={`Each keyword is searched on Google Maps from every point of the ${business.gridSize}×${business.gridSize} grid, as a phone would search it. Try the service and the city, the way customers search.`}
          action={<ButtonLink href={`/local/${business.id}/keywords`}>Add keywords</ButtonLink>}
        />
      ) : (
        <>
          <Briefing
            sentence={
              position >= 0 && check
                ? localSentence({ rows: readings, at: check.finishedAt ?? check.createdAt, previousAt, timeZone, latest: position === 0, newerFailed: !!failure })
                : localWaiting({ running: !!active, scheduled: business.scheduled, noResults: failure && noResultsBecause(failure) })
            }
          >
            {figures.length > 0 ? figures.map((f) => <FigureView key={f.id} data={f} />) : null}
          </Briefing>

          <Section
            title={keyword ? `“${keyword.keyword}”` : "Grid"}
            description={
              check
                ? `${check.id === shown[0]?.id ? (failure ? "Last good check" : "Latest check") : "Check"} of ${whenZoned(check)} · ${gridLabel(check.gridSize, check.radiusMiles)}${check.kind === "scheduled" ? " · scheduled" : ""}`
                : failure
                  ? `The last check ${failure.stuck ? "didn't start" : "failed"}, so the grid is empty.`
                  : "Not checked yet. Run a check to fill the grid."
            }
          >
            {keywords.length > 1 && <KeywordPicker keywords={keywords} current={keyword?.id} href={keywordHref} />}
            {check && points.length ? (
              <GridMap
                key={`${check.id}:${keyword?.id}`}
                points={points}
                center={{ lat: check.lat, lng: check.lng }}
                gridSize={check.gridSize}
                ours={ours}
                title={business.title}
                googleMap={googleStaticMapFor(ws) && keyword ? staticMapHref(business.id, check.id, keyword.id) : null}
              />
            ) : (
              <p className="text-sm text-secondary">
                {check
                  ? "This keyword wasn't part of this check."
                  : failure
                    ? `The map fills in once a check succeeds.${failure.retry ? " Press Check now to try again." : ""}`
                    : `The map fills in once the first check runs. Press Check now${business.scheduled ? ", or wait for the weekly check" : ""}.`}
              </p>
            )}
          </Section>

          <ByKeyword page={page} keywords={keywords} check={check} current={keyword?.id} />

          {check && points.length > 0 && <Competitors points={points} ours={ours} keyword={keyword!.keyword} />}
        </>
      )}
    </>
  );
}

/** One row per keyword, from the check on screen, compared with that keyword's previous check. */
function ByKeyword({ page, keywords, check, current }: { page: BusinessPage; keywords: LocalKeyword[]; check: LocalCheck | null; current?: number }) {
  const { business, checks, shown, stats } = page;
  if (!check) return null;
  const rows: KeywordRow[] = keywords.map((k) => {
    const s = stats.get(`${check.id}:${k.id}`) ?? EMPTY_STATS;
    const prev = previousFor(checks, check, k.id, stats);
    const last = shown.find((c) => (stats.get(`${c.id}:${k.id}`)?.answered ?? 0) > 0);
    const avg = avgRank(s);
    const change = prev ? rankChange(s, stats.get(`${prev.id}:${k.id}`)) : null;
    return {
      id: k.id,
      businessId: business.id,
      keyword: k.keyword,
      avgRank: avg == null ? null : Math.round(avg * 10) / 10,
      top3: top3Share(s),
      found: s.total ? foundLabel(s) : "–",
      change,
      delta: rankDelta(change),
      lastChecked: last ? (last.finishedAt ?? last.createdAt).toISOString() : null,
    };
  });
  return (
    <Section title="By keyword" description="Each keyword in this check, against its check before. Open one to put it on the map.">
      <KeywordsTable rows={rows} businessId={business.id} current={current} />
    </Section>
  );
}

function Competitors({ points, ours, keyword }: { points: Parameters<typeof competitorsAcrossGrid>[0]; ours: { cid: string | null; placeId: string | null }; keyword: string }) {
  const list = competitorsAcrossGrid(points, ours, 10);
  if (!list.length) return null;
  const answered = list[0].answered;
  const rows = list.map((c) => ({
    business: c.ours ? `${c.title} (you)` : c.title,
    category: c.category,
    present: `${c.present}/${answered}`,
    presentN: c.present,
    avgRank: Math.round(c.avgRank * 10) / 10,
    rating: c.rating != null ? `★ ${c.rating.toFixed(1)}${c.votes != null ? ` (${formatNumber(c.votes)})` : ""}` : null,
  }));
  return (
    <Section title="Top competitors across the grid" description={`Businesses Google Maps listed for “${keyword}”, by how many points they appear at, then their average rank there.`}>
      <DataTable
        rows={rows}
        filename="local-competitors"
        searchable={false}
        columns={[
          { key: "business", label: "Business" },
          ...(rows.some((r) => r.category) ? [{ key: "category", label: "Category" }] : []),
          { key: "present", label: "Points present", align: "right" as const, sortable: false, help: "The grid points where this business appears in the top 20, out of the points Google Maps answered." },
          { key: "avgRank", label: "Avg. rank", format: "position" as const, align: "right" as const, help: "The business's average rank over the grid points where it appears in the top 20." },
          ...(rows.some((r) => r.rating) ? [{ key: "rating", label: "Rating", align: "right" as const, sortable: false }] : []),
        ]}
      />
    </Section>
  );
}
