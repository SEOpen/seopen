import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { FilterBar } from "@/components/ui/filter-bar";
import { Label, Select } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { StatusLine } from "@/components/ui/status-line";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { cn } from "@/lib/utils";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { crawlLine, issuesFigures, issuesSentence } from "@/modules/audit/brief";
import { AuditTabs, SeverityBadge, first, qs } from "@/modules/audit/components/bits";
import { CrawlRun } from "@/modules/audit/components/crawl-run";
import { issueSummary, resolveCrawl } from "@/modules/audit/queries";
import { SiteWideNotices } from "@/modules/audit/components/site-wide-notices";
import { splitSiteWide } from "@/modules/audit/site-wide";
import { CATEGORIES, ISSUES, SEVERITIES, SEVERITY_LABEL, type Category, type Severity } from "@/modules/audit/taxonomy";
import { TRACKED_AUDIT_CODES } from "@/modules/fixes/catalog";

export const metadata = { title: "Audit issues" };

export default async function IssuesPage({ searchParams }: PageProps<"/audit/issues">) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const sp = await searchParams;
  const category = first(sp.category);
  const severity = first(sp.severity);
  const onlyNew = first(sp.new) === "1";
  const all = first(sp.all) === "1";
  const crawlParam = first(sp.crawl);

  const scope = projectScope(project);
  const description = `Every check the crawl ran on ${project.domain}, with why each one matters and how to fix it.`;
  const [{ crawl, previous, all: crawls }, timeZone] = await Promise.all([resolveCrawl(scope, crawlParam), currentTimeZone()]);
  if (!crawl) {
    return (
      <>
        <PageHeader title="Audit issues" description={description} />
        <AuditTabs />
        <CrawlRun scope={scope} />
        <EmptyState title="No finished crawl yet" description="After a crawl, each check that found something is listed here with the URLs it flagged, worst first." action={<ButtonLink href="/audit/crawls">Start a crawl</ButtonLink>} />
      </>
    );
  }
  const { rows, newUrls, fixedUrls } = await issueSummary(crawl, previous);
  const found = new Map(rows.map((r) => [r.code, r]));
  // "All checks" also lists checks that passed, so you can see what was tested.
  const list = (all ? Object.values(ISSUES).map((d) => found.get(d.code) ?? { ...d, count: 0, added: 0, fixed: 0 }) : rows.filter((r) => r.count > 0))
    .filter((r) => !category || r.category === category)
    .filter((r) => !severity || r.severity === severity)
    .filter((r) => !onlyNew || r.added > 0)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.count - a.count);

  // Notices on nearly every page come from the shared template; they fold away under their own heading.
  const shown = splitSiteWide(list, crawl.pagesCrawled);

  const base = { crawl: crawlParam, category, severity, new: onlyNew ? "1" : undefined, all: all ? "1" : undefined };
  const href = (over: Record<string, string | undefined>) => `/audit/issues${qs({ ...base, ...over })}`;
  const sevCount = (s: string) => rows.filter((r) => r.severity === s && (!category || r.category === category)).reduce((n, r) => n + r.count, 0);
  // Passed checks have nothing new, so "new" with "all checks" is the same list as "new" alone: three views, not four.
  const show = onlyNew ? "new" : all ? "all" : "found";

  return (
    <>
      <PageHeader title="Audit issues" description={description} />
      <AuditTabs />
      <StatusLine items={[crawlLine(crawl, timeZone), crawlParam && crawl.id !== crawls[0]?.id && "An earlier crawl, not the newest"]} />
      <CrawlRun scope={scope} />
      <Briefing sentence={issuesSentence(crawl, previous, newUrls, fixedUrls, timeZone)}>
        {issuesFigures({
          failing: rows.filter((r) => r.count > 0).length,
          newUrls,
          fixedUrls,
          crawl,
          previous,
          timeZone,
          links: { failing: `/audit/issues${qs({ crawl: crawlParam })}`, new: `/audit/issues${qs({ crawl: crawlParam, new: "1" })}`, passed: `/audit/issues${qs({ crawl: crawlParam, all: "1" })}` },
        }).map((f) => (
          <FigureView key={f.id} data={f} />
        ))}
      </Briefing>

      {/* One row: the two filters with many values are menus, and the three views of the list are a switch. */}
      <FilterBar action="/audit/issues" className="mt-6" fold={{ active: [category, severity, show !== "found", crawl.id !== crawls[0]?.id].filter(Boolean).length }}>
        <Label>
          Category
          <Select name="category" defaultValue={category ?? ""}>
            <option value="">All categories</option>
            {(Object.keys(CATEGORIES) as Category[]).map((c) => (
              <option key={c} value={c}>
                {CATEGORIES[c]}
              </option>
            ))}
          </Select>
        </Label>
        <Label>
          Severity
          <Select name="severity" defaultValue={severity ?? ""}>
            <option value="">All severities</option>
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {SEVERITY_LABEL[s]} ({formatNumber(sevCount(s))})
              </option>
            ))}
          </Select>
        </Label>
        {crawls.length > 1 && (
          <Label>
            Crawl
            <Select name="crawl" defaultValue={crawl.id}>
              {crawls.map((c) => (
                <option key={c.id} value={c.id}>
                  {formatDateTime(c.finishedAt, timeZone)}
                </option>
              ))}
            </Select>
          </Label>
        )}
        {/* The switch's choice rides along when a menu changes. */}
        {onlyNew && <input type="hidden" name="new" value="1" />}
        {all && <input type="hidden" name="all" value="1" />}
        <SegmentedLinks
          label="Which checks"
          className="mb-[5px]"
          options={[
            { href: href({ new: undefined, all: undefined }), label: "With issues", active: show === "found" },
            { href: href({ new: "1", all: undefined }), label: "New since last crawl", active: show === "new" },
            { href: href({ new: undefined, all: "1" }), label: "All checks, with passed", active: show === "all" },
          ]}
        />
      </FilterBar>

      {(shown.rest.length > 0 || !shown.siteWide.length) && (
        <ul className="panel divide-y divide-line-soft overflow-hidden">
          {shown.rest.map((r) => (
            <IssueRow key={r.code} row={r} crawlParam={crawlParam} />
          ))}
          {!list.length && (
            <li className="px-3 py-10 text-center text-sm text-muted">
              No issues match these filters.{" "}
              <Link href={`/audit/issues${qs({ crawl: crawlParam })}`} className="text-accent hover:underline">
                Clear filters
              </Link>
            </li>
          )}
        </ul>
      )}
      {shown.siteWide.length > 0 && (
        <SiteWideNotices count={shown.siteWide.length} className={shown.rest.length ? undefined : "mt-0"}>
          <ul className="panel divide-y divide-line-soft overflow-hidden">
            {shown.siteWide.map((r) => (
              <IssueRow key={r.code} row={r} crawlParam={crawlParam} />
            ))}
          </ul>
        </SiteWideNotices>
      )}
    </>
  );
}

type IssueRowData = { code: string; severity: Severity; count: number; added: number; fixed: number };

function IssueRow({ row: r, crawlParam }: { row: IssueRowData; crawlParam: string | undefined }) {
  const def = ISSUES[r.code];
  return (
    <li>
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-x-3 gap-y-1.5 px-3 @max-2xl/main:flex-wrap py-2.5 text-sm hover:bg-surface-2/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
          <SeverityBadge severity={r.severity} />
          <span className={cn("min-w-0 flex-1 @max-2xl/main:order-first @max-2xl/main:basis-full", !r.count && "text-muted")}>{def.title}</span>
          <span className="text-xs text-muted @max-2xl/main:hidden">{CATEGORIES[def.category]}</span>
          {r.added > 0 && <span className="data whitespace-nowrap text-bad">+{formatNumber(r.added)} new</span>}
          {r.fixed > 0 && <span className="data whitespace-nowrap text-good">−{formatNumber(r.fixed)} fixed</span>}
          <span className="data ml-auto flex w-14 justify-end">
            {r.count ? (
              formatNumber(r.count)
            ) : (
              <>
                <Check aria-hidden className="size-4 text-secondary" strokeWidth={1.5} />
                <span className="sr-only">Passed</span>
              </>
            )}
          </span>
          <ChevronDown aria-hidden className="size-3.5 shrink-0 text-muted transition-transform duration-[120ms] ease-instrument group-open:rotate-180" strokeWidth={1.5} />
        </summary>
        <div className="grid gap-3 border-t border-line-soft bg-surface-2/40 px-3 py-3 text-sm @2xl/main:grid-cols-[1fr_1fr_auto]">
          <div>
            <div className="text-xs font-medium text-muted">Why it matters</div>
            <p className="mt-0.5">{def.why}</p>
          </div>
          <div>
            <div className="text-xs font-medium text-muted">How to fix</div>
            <p className="mt-0.5">{def.fix}</p>
          </div>
          {r.count > 0 && (
            <div className="flex flex-col items-start gap-1.5 self-end">
              <Link href={`/audit/issues/${r.code}${qs({ crawl: crawlParam })}`} className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-accent underline-offset-3 hover:underline">
                View {formatNumber(r.count)} URL{r.count === 1 ? "" : "s"}
                <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
              </Link>
              {/* Only the checks Fixes tracks have fixes to open. */}
              {TRACKED_AUDIT_CODES.has(r.code) && (
                <Link href={`/fixes${qs({ code: r.code })}`} className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-accent underline-offset-3 hover:underline">
                  Open its fixes
                  <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
                </Link>
              )}
            </div>
          )}
        </div>
      </details>
    </li>
  );
}
