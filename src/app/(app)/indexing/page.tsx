import { NoProject } from "@/components/require-project";
import { Callout } from "@/components/ui/callout";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { formatDateTime, formatDateTimeZoned, formatNumber } from "@/lib/format";
import { jobRhythmWords } from "@/lib/job-schedule";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { gscSource, plainState } from "@/modules/google/brief";
import { GscBriefing, gscPropertyContext } from "@/modules/google/ui/context";
import { checkIndexingNow } from "@/modules/indexing/actions";
import { indexingFigures, indexingSentence } from "@/modules/indexing/brief";
import { indexingView, linkHints } from "@/modules/indexing/data";
import { CheckIndexingNow } from "@/modules/indexing/ui/check-now";
import { RequestedList, RequestQueue } from "@/modules/indexing/ui/request-queue";
import { IndexingTabs } from "@/modules/indexing/ui/tabs";

export const metadata = { title: "Indexing" };

const PAGE = { title: "Indexing", description: "Which pages in your sitemap Google hasn't indexed, and which are worth asking it to index." };

export default async function IndexingPage({ searchParams }: PageProps<"/indexing">) {
  const sp = await searchParams;
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  // IndexNow needs no Google account, so its tab stays above the connect panel.
  const [ctx, view, timeZone] = await Promise.all([gscPropertyContext(sp, PAGE, <IndexingTabs />), indexingView(projectScope(project)), currentTimeZone()]);
  if (!ctx.ready) return ctx.view;

  const s = view.settings;
  // "Every 4 hours", from the one schedule map the worker's cron line is held to.
  const every = jobRhythmWords("indexing.sync", timeZone).toLowerCase();
  const nothingNotIndexed = view.counts.inspected > 0 && view.toRequest.length === 0 && view.requested.length === 0 && view.others.length === 0;
  const hints = await linkHints(projectScope(project), view.toRequest.map((p) => p.url));
  const rows = (list: typeof view.notIndexed) =>
    list.map((p) => ({
      ...p,
      coverage: p.coverage ? plainState(p.coverage) : "–",
      lastCrawl: p.lastCrawlTime ? formatDateTime(p.lastCrawlTime, timeZone) : "Never",
      checked: p.inspectedAt ? formatDateTime(p.inspectedAt, timeZone) : "–",
      indexed: p.indexedAt ? formatDateTime(p.indexedAt, timeZone) : "–",
      open: p.inspectionLink,
      openLabel: "Open in Search Console",
    }));

  return (
    <>
      <PageHeader {...PAGE} actions={<CheckIndexingNow action={checkIndexingNow.bind(null, project.id)} every={every} />} />
      <IndexingTabs />
      <StatusLine
        items={[
          gscSource(ctx.project.gscProperty),
          s?.sitemapReadAt && `Sitemap ${s.sitemapUrl} read ${formatDateTimeZoned(s.sitemapReadAt, timeZone)}${s.sitemapPages && s.sitemapPages > view.counts.pages ? `, the first ${formatNumber(view.counts.pages)} of ${formatNumber(s.sitemapPages)} pages kept` : ""}`,
          `Checked ${every} with URL Inspection, a few hundred pages a day`,
        ]}
      />
      <GscBriefing sentence={indexingSentence(view)} figures={indexingFigures(view)} />

      <div className="mt-6 flex flex-col gap-3">
        {s?.sitemapError && (
          <Callout tone="warn" title="The sitemap couldn't be read">
            {s.sitemapError} {view.counts.pages ? "The list below is from the last good read." : ""}
          </Callout>
        )}
        {s?.inspectError && <Callout tone="warn" title="Inspections paused">{s.inspectError}</Callout>}
        {/* Before the first answers there is no list to show, so the page says what will be here and the one way to hurry it. */}
        {view.counts.pages === 0 && !s?.sitemapError && (
          <EmptyState title="No sitemap pages checked yet" description={`This page lists the sitemap's pages Google hasn't indexed, with the ones worth a Request Indexing first. The first check reads the sitemap, then asks Google about each page. It runs ${every}, or press Check now above.`} />
        )}
        {view.counts.pages > 0 && view.counts.inspected === 0 && (
          <EmptyState title="Waiting for Google's first answers" description={`The sitemap's ${formatNumber(view.counts.pages)} pages are found. Google is asked about a few hundred a day, and the pages it hasn't indexed are listed here as its answers arrive.`} />
        )}
        {nothingNotIndexed && (
          <EmptyState
            title="Nothing is waiting on you"
            description={view.counts.unchecked ? `Every page Google has answered about so far is indexed. ${formatNumber(view.counts.unchecked)} still to check.` : "Google has indexed every page in the sitemap."}
          />
        )}
      </div>

      {view.counts.inspected > 0 && !nothingNotIndexed && (
        <>
          <RequestQueue projectId={project.id} pages={view.toRequest} hints={hints} requestedToday={view.requestedToday} timeZone={timeZone} />
          <RequestedList projectId={project.id} pages={view.requested} timeZone={timeZone} />
        </>
      )}

      {view.others.length > 0 && (
        <Section title="Not indexed for other reasons" description="Request Indexing won't help these until they change. Fix first pages have something stopping Google (noindex, robots.txt, an error, a redirect); duplicates point Google at another page.">
          <DataTable
            filename={`${project.domain}-not-indexed`}
            columns={[
              { key: "url", label: "Page", format: "url" },
              { key: "label", label: "What to do", format: "badge" },
              { key: "coverage", label: "Google says" },
              { key: "lastCrawl", label: "Last crawl", data: true },
              { key: "open", label: "Search Console", format: "url", labelKey: "openLabel" },
            ]}
            rows={rows(view.others)}
          />
        </Section>
      )}

      {view.nowIndexed.length > 0 && (
        <Section title="Now indexed" description="Pages Google indexed in the last 30 days after an earlier check found them missing.">
          <DataTable
            filename={`${project.domain}-now-indexed`}
            columns={[
              { key: "url", label: "Page", format: "url" },
              { key: "indexed", label: "Found indexed", data: true },
            ]}
            rows={rows(view.nowIndexed)}
          />
        </Section>
      )}
    </>
  );
}
