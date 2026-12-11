import Link from "next/link";
import type { ReactNode } from "react";
import { DataTable } from "@/components/ui/data-table";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { formatDate, formatNumber } from "@/lib/format";
import { projectScope, workspaceTimeZone } from "@/lib/workspace";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { noisyNote, opportunitiesSentence, opportunityFigures, pageLabels, searchConsoleSpan, urlPath } from "@/modules/google/brief";
import { likelyBotNote } from "@/modules/google/bot-queries";
import { gscByQuery, gscPagesSincePrevious, gscStrikingPages, topPageByQuery } from "@/modules/google/data";
import { declining, lowCtr, parseRange, rangeKey, STRIKING_RANGES, strikingDistance, strikingFormula, strikingMinImpressions } from "@/modules/google/insights";
import { GscBriefing, gscContext } from "@/modules/google/ui/context";
import { GscTable } from "@/modules/google/ui/gsc-table";
import { hrefWith, PeriodControls } from "@/modules/google/ui/period";
import { GscStatus, GscTabs } from "@/modules/google/ui/status";
import { brandTerms } from "@/modules/fixes/coverage";
import { FOCUS_WORDS, focusWords, latestCrawlPages, opportunityHints } from "@/modules/fixes/opportunity-hints";

export const metadata = { title: "Opportunities · Search Console" };

const PAGE = { title: "Opportunities", description: "Pages and searches where a small change could win more clicks from Google." };

/** A list with nothing in it says so in a line, so three empty tables don't stack up. */
function None({ children }: { children: ReactNode }) {
  return <p className="text-sm text-secondary">{children}</p>;
}

/** The small print under a list's one-line description: what the table leaves out and where its advice comes from. */
function Notes({ children, warn }: { children: ReactNode; warn?: string | null }) {
  return (
    <>
      <p className="mt-1 max-w-[88ch]">{children}</p>
      {warn && <p className="mt-1 text-warn">{warn}</p>}
    </>
  );
}

/** The most rows each table shows. */
const TABLE_ROWS = 200;

/** What a table leaves out, for the end of its description. */
const shownNote = (total: number, order: string) => (total > TABLE_ROWS ? ` The table shows the ${TABLE_ROWS} ${order}.` : "");

export default async function OpportunitiesPage({ searchParams }: PageProps<"/gsc/opportunities">) {
  const sp = await searchParams;
  const ctx = await gscContext(sp, PAGE);
  if (!ctx.ready) return ctx.view;
  const { project, periods, choice, data } = ctx;

  // Thresholds scale with the period so a 7-day view still finds something.
  const scale = Math.max(choice.days / 28, 0.25);
  const minPrevClicks = Math.max(3, Math.round(10 * scale));
  const [lo, hi] = String(sp.positions ?? "").split("-");
  const positions = parseRange(lo, hi);
  const byPage = sp.group !== "query";
  const [queries, prevPages, close] = await Promise.all([
    gscByQuery(projectScope(project), periods.current, periods.previous),
    // Driven from the compare period, so pages that lost all their clicks still show up.
    periods.previous ? gscPagesSincePrevious(projectScope(project), periods.current, periods.previous, minPrevClicks) : [],
    byPage ? gscStrikingPages(projectScope(project), periods.current, { positions, minImpressions: strikingMinImpressions(choice.days) }) : null,
  ]);
  // The tables show the top of each list; the counts and the missed clicks read the whole of it.
  const allStriking = strikingDistance(queries, strikingMinImpressions(choice.days), positions);
  // Expected CTR is only meaningful per query: a page's position averages many queries.
  const allLow = lowCtr(queries, Math.round(100 * scale));
  const allDown = declining(prevPages, minPrevClicks);
  const striking = allStriking.slice(0, TABLE_ROWS);
  const low = allLow.slice(0, TABLE_ROWS);
  const down = allDown.slice(0, TABLE_ROWS);
  const closePages = close?.pages.slice(0, TABLE_ROWS) ?? [];
  const bestPage = await topPageByQuery(projectScope(project), periods.current, [...(byPage ? closePages.map((p) => p.topQuery.query) : striking.map((r) => r.key)), ...low.map((r) => r.key)]);
  // What to change, from the newest crawl: on each listed page, or on each listed search's best page.
  const hintPages = byPage ? closePages.map((p) => p.page) : striking.map((r) => bestPage.get(r.key)).filter((p): p is string => !!p);
  const [crawl, timeZone] = await Promise.all([latestCrawlPages(projectScope(project), hintPages), workspaceTimeZone(projectScope(project))]);
  const brand = brandTerms(project.domain);
  // By query, one page can be the best page for dozens of searches: each names only that page's focus words.
  const focus = !byPage && crawl ? focusWords(striking.map((r) => ({ query: r.key, page: bestPage.get(r.key), impressions: r.impressions })), crawl.pages, brand) : null;
  const hintFor = (query: string, page: string | undefined, best: string | undefined) =>
    !page || !crawl ? "" : opportunityHints({ query, page, bestPage: best, crawl: crawl.pages.get(page) ?? null, medianLinksIn: crawl.medianLinksIn, brand, focus: focus ? (focus.get(page) ?? new Set()) : undefined }).join("; ");
  const crawlNote = crawl
    ? ` What to change is what the site audit crawl${crawl.at ? ` of ${formatDate(crawl.at, timeZone)}` : ""} found on the page; Page refresh reads the live one.`
    : " Run a site audit to see what to change on each page.";
  const withPage = (r: { key: string }): Record<string, unknown> => {
    const page = bestPage.get(r.key) ?? "";
    return { ...r, page, pagePath: page ? urlPath(page) : "", botNote: likelyBotNote(r.key) };
  };
  // A Note column only when a listed search looks like another tool's rank check.
  const botColumn = (rows: { key: string }[]) => (rows.some((r) => likelyBotNote(r.key)) ? [{ key: "botNote", label: "Note", format: "badge" as const }] : []);
  const hasPage = (rows: { key: string }[]) => rows.some((r) => bestPage.has(r.key));
  const downLabel = pageLabels(down.map((r) => r.key));
  const counts = { striking: allStriking.length, low: allLow.length, declining: allDown.length, missedClicks: allLow.reduce((n, r) => n + r.missedClicks, 0), queriesRead: queries.length, range: positions };
  const win = { periods, compare: choice.compare, first: data.first };
  const span = searchConsoleSpan(periods.current);
  const noisy = noisyNote(data);
  const closeLabel = pageLabels(closePages.map((p) => p.page));
  const path = "/gsc/opportunities";
  const strikingControls = (
    <>
      <SegmentedLinks label="Positions" options={STRIKING_RANGES.map((r) => ({ href: hrefWith(path, sp, { positions: rangeKey(r) }), label: `${r.min}–${r.max}`, active: rangeKey(r) === rangeKey(positions) }))} />
      <SegmentedLinks
        label="Group"
        options={[
          { href: hrefWith(path, sp, { group: "page" }), label: "Group by page", active: byPage },
          { href: hrefWith(path, sp, { group: "query" }), label: "By query", active: !byPage },
        ]}
      />
    </>
  );

  return (
    <>
      <PageHeader
        {...PAGE}
        description={
          <>
            {PAGE.description}{" "}
            {/* Fixes reads the last 28 days of this same data, page by page, and adds only the strongest of each kind (src/modules/fixes/sync.ts). */}
            <Link href="/fixes" className="text-accent underline-offset-3 hover:underline">
              Fixes
            </Link>{" "}
            turns the strongest of these into tasks, page by page, from the last 28 days. This page lists more of them, by search as well, for the period you pick.
          </>
        }
        actions={<PeriodControls path="/gsc/opportunities" sp={sp} choice={choice} />}
      />
      <GscTabs />
      <GscStatus project={project} last={data.last} />
      <GscBriefing sentence={opportunitiesSentence(counts)} figures={opportunityFigures(counts, win, choice.days)} />
      {byPage && close ? (
        <Section
          title={`Pages close to the top (${formatNumber(close.pages.length)})`}
          className="mt-6"
          actions={strikingControls}
          description={
            <>
              <p>
                Pages whose searches sit at average position {positions.min}–{positions.max}, by the page Google showed for each search. A small ranking gain moves them onto page one or into the top few results.
              </p>
              <Notes warn={noisy}>
                {span}.{shownNote(close.pages.length, "with the highest scores")}
                {crawlNote}
                {close.truncated ? " Read from the searches with the most impressions only." : ""}
              </Notes>
            </>
          }
        >
          {closePages.length === 0 ? (
            <None>No page has searches in this range in this period. Try a wider range of positions or a longer period.</None>
          ) : (
            <DataTable
              filename={`${project.domain}-striking-distance-pages`}
              initialSort={{ key: "score", desc: true }}
              columns={[
                { key: "path", label: "Page", format: "link", href: "/gsc/page?url={page}" },
                // The formula is the one the score is worked out with (strikingFormula in insights.ts), for the range picked.
                { key: "score", label: "Score", format: "number", help: `${strikingFormula(positions)} A higher score means more impressions close to page one.` },
                { key: "queries", label: "Searches in range", format: "number" },
                { key: "impressions", label: "Impressions", format: "number" },
                { key: "bestPosition", label: "Best position", format: "position" },
                { key: "topQuery", label: "Top search", format: "link", href: "/gsc/query?q={topQuery}" },
                { key: "topPosition", label: "Its position", format: "position" },
                ...(crawl ? [{ key: "hint", label: "What to change", format: "text" as const }] : []),
                // "Refresh" alone read as reloading the row: it opens Page refresh for this page.
                { key: "refresh", label: "Page refresh", format: "link", href: "/content/refresh?url={page}" },
              ]}
              rows={closePages.map((p) => ({ page: p.page, path: closeLabel(p.page), score: Math.round(p.score), queries: p.queries, impressions: p.impressions, bestPosition: p.bestPosition, topQuery: p.topQuery.query, topPosition: p.topQuery.position, hint: hintFor(p.topQuery.query, p.page, bestPage.get(p.topQuery.query)), refresh: "Open" }))}
            />
          )}
        </Section>
      ) : (
        <Section
          title={`Searches close to the top (${formatNumber(counts.striking)})`}
          className="mt-6"
          actions={strikingControls}
          description={
            <>
              <p>{`Searches at average position ${positions.min}–${positions.max} with real impressions. A small ranking gain moves them onto page one or into the top few results.`}</p>
              <Notes warn={noisy}>{`${span}.${shownNote(counts.striking, "with the most impressions")}${hasPage(striking) ? `${crawlNote}${crawl ? ` A page is asked for at most ${FOCUS_WORDS} words for its title or H1: the ones its searches here miss most, by impressions.` : ""}` : ""}`}</Notes>
            </>
          }
        >
          {striking.length === 0 ? (
            <None>No search sits in this range in this period. Try a wider range of positions or a longer period.</None>
          ) : (
            <DataTable
              filename={`${project.domain}-striking-distance`}
              initialSort={{ key: "impressions", desc: true }}
              columns={[
                { key: "key", label: "Query", format: "link", href: "/gsc/query?q={key}" },
                { key: "position", label: "Position", format: "position" },
                { key: "impressions", label: "Impressions", format: "number" },
                { key: "clicks", label: "Clicks", format: "number" },
                { key: "ctr", label: "CTR", format: "pct" },
                ...(hasPage(striking) ? [{ key: "pagePath", label: "Best page", format: "link" as const, href: "/gsc/page?url={page}" }] : []),
                ...(crawl && hasPage(striking) ? [{ key: "hint", label: "What to change", format: "text" as const }] : []),
                ...botColumn(striking),
              ]}
              rows={striking.map((r) => ({ ...withPage(r), hint: hintFor(r.key, bestPage.get(r.key), bestPage.get(r.key)) }))}
            />
          )}
        </Section>
      )}

      <Section
        title={`Fewer clicks than expected (${formatNumber(counts.low)})`}
        description={
          <>
            <p>Top-10 searches getting under half the clicks a typical result at that position gets.</p>
            <Notes>Rewrite the ranking page&apos;s title and description, or check which search features push it down.{shownNote(counts.low, "missing the most clicks")}</Notes>
          </>
        }
      >
        {low.length === 0 ? (
          <None>No top-10 search is far under its expected clicks in this period.</None>
        ) : (
          <DataTable
            filename={`${project.domain}-low-ctr`}
            initialSort={{ key: "missedClicks", desc: true }}
            columns={[
              { key: "key", label: "Query", format: "link", href: "/gsc/query?q={key}" },
              { key: "position", label: "Position", format: "position" },
              { key: "impressions", label: "Impressions", format: "number" },
              { key: "ctr", label: "CTR", format: "pct" },
              { key: "expectedCtr", label: "Expected CTR", format: "pct" },
              { key: "missedClicks", label: "Missed clicks", format: "number" },
              ...(hasPage(low) ? [{ key: "pagePath", label: "Ranking page", format: "link" as const, href: "/gsc/page?url={page}" }] : []),
              ...botColumn(low),
            ]}
            rows={low.map(withPage)}
          />
        )}
      </Section>

      <Section
        title={`Pages losing clicks (${formatNumber(counts.declining)})`}
        description={periods.previous ? `Pages whose clicks fell 30% or more against the compare period.${shownNote(counts.declining, "that lost the most clicks")}` : "Pages whose clicks fell against an earlier period."}
      >
        {!periods.previous ? (
          <None>{choice.compare === "none" ? "Pick a compare period above to find pages that lost clicks." : "There is no earlier data to compare with yet."}</None>
        ) : down.length === 0 ? (
          <None>No page lost 30% or more of its clicks against the compare period.</None>
        ) : (
          <GscTable
            filename={`${project.domain}-declining`}
            initialSort={{ key: "lostClicks", desc: true }}
            columns={[
              { key: "path", label: "Page", format: "link", href: "/gsc/page?url={key}" },
              { key: "prevClicks", label: "Clicks before", format: "number" },
              { key: "clicks", label: "Clicks now", format: "number" },
              { key: "change", label: "Clicks change, %", format: "pct" },
              { key: "lostClicks", label: "Lost clicks", format: "number" },
              { key: "positionDelta", label: "Position change", format: "position-change" },
            ]}
            rows={down.map((r) => ({ ...r, path: downLabel(r.key) }))}
          />
        )}
      </Section>
    </>
  );
}
