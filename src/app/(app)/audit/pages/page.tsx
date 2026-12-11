import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { StatusLine } from "@/components/ui/status-line";
import { formatNumber } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { crawlLine, filledColumns, pageStats, pagesFigures, pagesSentence } from "@/modules/audit/brief";
import { AuditTabs, FilterScroll, first, qs } from "@/modules/audit/components/bits";
import { CrawlRun } from "@/modules/audit/components/crawl-run";
import { crawlPages, issueRows, resolveCrawl } from "@/modules/audit/queries";
import { STATUS_CLASSES, statusClass } from "@/modules/audit/status";

export const metadata = { title: "Crawled pages" };

export default async function CrawledPages({ searchParams }: PageProps<"/audit/pages">) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const sp = await searchParams;
  const status = first(sp.status);
  const crawlParam = first(sp.crawl);
  const scope = projectScope(project);
  const description = `Every URL the crawl reached on ${project.domain}, with how it answered and what the crawl read on it.`;
  const [{ crawl }, timeZone] = await Promise.all([resolveCrawl(scope, crawlParam), currentTimeZone()]);

  if (!crawl) {
    return (
      <>
        <PageHeader title="Crawled pages" description={description} />
        <AuditTabs />
        <CrawlRun scope={scope} />
        <EmptyState title="No finished crawl yet" description="After a crawl, every URL it reached is listed here with its status, title, word count, links and load time." action={<ButtonLink href="/audit/crawls">Start a crawl</ButtonLink>} />
      </>
    );
  }
  const [all, issues] = await Promise.all([crawlPages(crawl), issueRows(crawl)]);
  const cls = STATUS_CLASSES.find((c) => c.key === status);
  const rows = (cls ? all.filter((p) => statusClass(p.statusCode) === cls.key) : all).map((p) => ({
    url: p.url,
    statusCode: p.statusCode,
    title: p.title,
    issueCount: p.issueCount,
    depth: p.depth,
    wordCount: p.wordCount,
    internalLinksIn: p.internalLinksIn,
    internalLinksOut: p.internalLinksOut,
    loadTimeMs: p.loadTimeMs,
    indexableLabel: p.indexable == null ? null : p.indexable ? "Yes" : "No",
  }));
  const stats = pageStats(all, issues);

  return (
    <>
      <PageHeader title="Crawled pages" description={description} />
      <AuditTabs />
      <StatusLine items={[crawlLine(crawl, timeZone)]} />
      <CrawlRun scope={scope} />
      <Briefing sentence={pagesSentence(stats, crawl, timeZone)}>
        {pagesFigures(stats, crawl, timeZone, { redirects: `/audit/pages${qs({ crawl: crawlParam, status: "3xx" })}` }).map((f) => (
          <FigureView key={f.id} data={f} />
        ))}
      </Briefing>
      <div className="mt-6 mb-3">
        <FilterScroll>
          <SegmentedLinks
            label="Status"
            options={[
              { href: `/audit/pages${qs({ crawl: crawlParam })}`, label: `All ${formatNumber(all.length)}`, active: !cls },
              ...STATUS_CLASSES.flatMap((c) => {
                const n = all.filter((p) => statusClass(p.statusCode) === c.key).length;
                return n ? [{ href: `/audit/pages${qs({ crawl: crawlParam, status: c.key })}`, label: `${c.label} ${formatNumber(n)}`, active: cls?.key === c.key }] : [];
              }),
            ]}
          />
        </FilterScroll>
      </div>
      <DataTable
        filename="audit-pages"
        pageSize={100}
        initialSort={{ key: "issueCount", desc: true }}
        columns={filledColumns(
          [
            { key: "url", label: "URL", format: "url" as const },
            { key: "statusCode", label: "Status", format: "number" as const, width: 64 },
            { key: "title", label: "Title" },
            { key: "issueCount", label: "Issues", format: "number" as const, help: "How many checks this URL failed in the crawl: errors, warnings and notices together." },
            { key: "depth", label: "Depth", format: "number" as const, help: "Clicks from the homepage to this page, as the crawler counted them." },
            { key: "wordCount", label: "Words", format: "number" as const, help: "Words of plain text the crawler read on the page." },
            { key: "internalLinksIn", label: "Links in", format: "number" as const, help: "Links pointing at this page that the crawler counted." },
            { key: "internalLinksOut", label: "Links out", format: "number" as const, help: "Links on this page to other pages of the site." },
            { key: "loadTimeMs", label: "Load (ms)", format: "number" as const, help: "How long the page took to load for the crawler, in milliseconds. One reading, not what visitors get." },
            { key: "indexableLabel", label: "Indexable", format: "badge" as const },
          ],
          rows,
        )}
        rows={rows}
      />
    </>
  );
}
