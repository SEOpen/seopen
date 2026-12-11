import Link from "next/link";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { checkGate } from "@/lib/billing/check-gate";
import { isInternal } from "@/lib/billing/gates";
import { pageFailure } from "@/lib/check-failure";
import { formatDateTimeZoned, formatNumber } from "@/lib/format";
import { jobRhythmWords } from "@/lib/job-schedule";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { auditFigures, auditSentence, crawlExtent, crawlPoints, earlierCrawl, wholeScore } from "@/modules/audit/brief";
import { AuditTabs, FixesNext, SeverityBadge, StatusBar, qs } from "@/modules/audit/components/bits";
import { crawlFailureCallout } from "@/modules/audit/components/crawl-failure";
import { CrawlAction, CrawlRun } from "@/modules/audit/components/crawl-run";
import { CrawlTrend } from "@/modules/audit/components/crawl-trend";
import { SiteWideNotices } from "@/modules/audit/components/site-wide-notices";
import { activeCrawl, getSettings } from "@/modules/audit/crawl";
import { auditFailure } from "@/modules/audit/failure";
import { issueSummary, listCrawls, resolveCrawl, statusBreakdown, type IssueSummary } from "@/modules/audit/queries";
import { splitSiteWide } from "@/modules/audit/site-wide";
import { CATEGORIES, ISSUE_LIST, SEVERITIES, SEVERITY_LABEL, type Category } from "@/modules/audit/taxonomy";
import { fixCounts, similarPairs } from "@/modules/fixes/queries";

export const metadata = { title: "Site audit" };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function AuditPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);

  const [ws, gate, timeZone, settings, running, { crawl, previous, all }, [newest]] = await Promise.all([currentWorkspace(), checkGate(project.workspaceId), currentTimeZone(), getSettings(scope), activeCrawl(scope), resolveCrawl(scope), listCrawls(scope, 1)]);
  const [summary, status, fixes, pairs] = crawl ? await Promise.all([issueSummary(crawl, previous), statusBreakdown(crawl), fixCounts(scope), similarPairs(scope, crawl)]) : [null, null, null, null];
  // Notices on nearly every page come from the shared template; they fold away so a new issue isn't buried under them.
  const issues = splitSiteWide(summary?.rows ?? [], crawl?.pagesCrawled);
  // The same reading as Overview, so a crawl someone cancelled isn't a failure here either.
  const failure = pageFailure(auditFailure(newest, project.id, timeZone), gate("audit", project.id));
  const lastFailed = failure ? newest : null;

  return (
    <>
      <PageHeader title="Site audit" description={`The technical SEO issues a crawl of ${project.domain} found, and how they changed since the crawl before.`} actions={<CrawlAction running={running} />} />
      <AuditTabs />
      {crawl && (
        <StatusLine
          items={[
            `Crawl finished ${formatDateTimeZoned(crawl.finishedAt, timeZone)}`,
            capitalize(crawlExtent(crawl)),
            crawl.enableJavascript ? "JavaScript was run" : "JavaScript was not run",
            <Link key="weekly" href="/audit/crawls" className="underline-offset-3 hover:text-fg hover:underline">
              {settings.weeklyEnabled ? `Re-crawls ${jobRhythmWords("audit.schedule", timeZone)}` : "Weekly re-crawl is off"}
            </Link>,
          ]}
        />
      )}

      <CrawlRun scope={scope} active={running} />
      {lastFailed && failure && !running && crawlFailureCallout({ newest: lastFailed, failure, crawl, rawErrors: isInternal(ws), timeZone, retryHref: "/audit/crawls" })}

      {crawl ? (
        <Briefing sentence={auditSentence({ crawl, previous, newUrls: summary?.newUrls, fixedUrls: summary?.fixedUrls }, timeZone)}>
          {auditFigures(crawl, previous, timeZone).map((f) => (
            <FigureView key={f.id} data={f} />
          ))}
        </Briefing>
      ) : (
        <>
          <Briefing sentence={auditSentence({ crawl: null, running: !!running, failed: !!lastFailed }, timeZone)} />
          <div className="mt-6">
            <EmptyState
              title="What a crawl checks"
              description={`SEOpen crawls ${project.domain} and runs ${formatNumber(ISSUE_LIST.length)} checks on its pages: broken links, missing titles, pages kept out of the index, blocked crawlers and more. Each issue comes with why it matters and how to fix it.`}
              action={!running && <ButtonLink href="/audit/crawls">Start a crawl</ButtonLink>}
            />
          </div>
        </>
      )}

      {crawl && summary && status && (
        <>
          <div className="module-rail">
            <div>
              <Section
                title="Top issues"
                actions={
                  <Link href="/audit/issues" className="text-xs text-accent hover:underline">
                    All issues
                  </Link>
                }
              >
                <TopIssues rows={issues.rest.filter((r) => r.count > 0).slice(0, 8)} />
                {!!fixes?.open && <FixesNext pairs={pairs?.all} />}
              </Section>
              {issues.siteWide.length > 0 && (
                <SiteWideNotices count={issues.siteWide.length}>
                  <TopIssues rows={issues.siteWide} />
                </SiteWideNotices>
              )}
              <Section title="Issues by category" description="Issues per category and severity, one for each URL a check flags. Select a number to filter.">
                <CategoryMatrix rows={summary.rows} />
              </Section>
            </div>
            <div>
              <Section
                title="Since the last crawl"
                description={previous ? `Compared with ${earlierCrawl(previous, crawl, timeZone)}` : undefined}
                actions={
                  previous && (
                    <Link className="text-xs text-accent hover:underline" href={`/audit/compare${qs({ a: previous.id, b: crawl.id })}`}>
                      Compare crawls
                    </Link>
                  )
                }
              >
                <SinceLast hasPrevious={!!previous} newUrls={summary.newUrls} fixedUrls={summary.fixedUrls} rows={summary.rows} />
              </Section>
              <Section
                title="Crawled URLs"
                description={`${formatNumber(crawl.pagesCrawled)} pages`}
                actions={
                  <Link href="/audit/pages" className="text-xs text-accent hover:underline">
                    All pages
                  </Link>
                }
              >
                <StatusBar counts={status} />
              </Section>
            </div>
          </div>

          <Section title="Health and issues over time" description={`${all.length} finished crawl${all.length === 1 ? "" : "s"}`}>
            {all.length < 2 ? (
              <CrawlTrend title="Health score" points={crawlPoints(all, wholeScore, timeZone)} format="score" />
            ) : (
              <div className="grid gap-6 @3xl/main:grid-cols-3">
                <CrawlTrend title="Health score" points={crawlPoints(all, wholeScore, timeZone)} format="score" />
                <CrawlTrend title="Errors" points={crawlPoints(all, (c) => c.errors, timeZone)} />
                <CrawlTrend title="Warnings" points={crawlPoints(all, (c) => c.warnings, timeZone)} />
              </div>
            )}
          </Section>
        </>
      )}
    </>
  );
}

function TopIssues({ rows }: { rows: IssueSummary[] }) {
  if (!rows.length) return <p className="text-sm text-muted">No issues found in this crawl.</p>;
  const anyNew = rows.some((r) => r.added > 0);
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="table-head">
          <tr>
            <th className="h-9 px-3 text-left font-medium">Severity</th>
            <th className="h-9 px-3 text-left font-medium">Issue</th>
            <th className="h-9 px-3 text-left font-medium @max-2xl/main:hidden">Category</th>
            {anyNew && <th className="h-9 px-3 text-right font-medium">New</th>}
            <th className="h-9 px-3 text-right font-medium">URLs</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.code} className="border-t border-line-soft hover:bg-surface-2/60">
              <td className="px-3 py-2.5">
                <SeverityBadge severity={r.severity} />
              </td>
              <td className="min-w-40 px-3 py-2.5">
                <Link href={`/audit/issues/${r.code}`} className="underline-offset-4 hover:underline">
                  {r.title}
                </Link>
              </td>
              <td className="px-3 py-2.5 text-muted @max-2xl/main:hidden">{CATEGORIES[r.category as Category]}</td>
              {anyNew && <td className="data px-3 py-2.5 text-right text-bad">{r.added > 0 ? `+${formatNumber(r.added)}` : <span className="text-muted">–</span>}</td>}
              <td className="data px-3 py-2.5 text-right">{formatNumber(r.count)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CategoryMatrix({ rows }: { rows: { category: string; severity: string; count: number }[] }) {
  const cell = (cat: string, sev: string) => rows.filter((r) => r.category === cat && r.severity === sev).reduce((n, r) => n + r.count, 0);
  const cats = (Object.keys(CATEGORIES) as Category[]).filter((c) => SEVERITIES.some((s) => cell(c, s) > 0));
  if (!cats.length) return <p className="text-sm text-muted">No issues in any category.</p>;
  return (
    <div className="panel overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="table-head">
          <tr>
            <th className="h-9 px-3 text-left font-medium">Category</th>
            {SEVERITIES.map((s) => (
              <th key={s} className="h-9 px-3 text-right font-medium">
                {SEVERITY_LABEL[s]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {cats.map((c) => (
            <tr key={c} className="border-t border-line-soft">
              <td className="px-3 py-2.5">
                <Link href={`/audit/issues${qs({ category: c })}`} className="underline-offset-4 hover:underline">
                  {CATEGORIES[c]}
                </Link>
              </td>
              {SEVERITIES.map((s) => {
                const n = cell(c, s);
                return (
                  <td key={s} className="data px-3 py-2.5 text-right">
                    {n ? (
                      <Link href={`/audit/issues${qs({ category: c, severity: s })}`} className="underline-offset-4 hover:underline">
                        {formatNumber(n)}
                      </Link>
                    ) : (
                      <span className="text-muted">–</span>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SinceLast({ hasPrevious, newUrls, fixedUrls, rows }: { hasPrevious: boolean; newUrls: number; fixedUrls: number; rows: IssueSummary[] }) {
  if (!hasPrevious) return <p className="text-sm text-muted">Shows changes once there are two crawls.</p>;
  if (!newUrls && !fixedUrls) return <p className="text-sm text-muted">No issues came or went.</p>;
  return (
    <div className="flex flex-col gap-4 text-sm">
      <ChangeList title="New issues" total={newUrls} rows={rows.filter((r) => r.added > 0).map((r) => ({ ...r, n: r.added }))} tone="bad" />
      <ChangeList title="Fixed issues" total={fixedUrls} rows={rows.filter((r) => r.fixed > 0).map((r) => ({ ...r, n: r.fixed }))} tone="good" />
    </div>
  );
}

function ChangeList({ title, total, rows, tone }: { title: string; total: number; rows: { code: string; title: string; n: number }[]; tone: "good" | "bad" }) {
  if (!rows.length) return null;
  return (
    <div>
      <h3 className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-medium">
        {title} <span className="data">{formatNumber(total)}</span>
      </h3>
      <ul className="flex flex-col gap-1">
        {rows.slice(0, 6).map((r) => (
          <li key={r.code} className="flex justify-between gap-2">
            <Link href={`/audit/issues/${r.code}`} className="min-w-0 truncate text-secondary underline-offset-4 hover:text-fg hover:underline">
              {r.title}
            </Link>
            <span className={`data ${tone === "good" ? "text-good" : "text-bad"}`}>
              {tone === "good" ? "−" : "+"}
              {formatNumber(r.n)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
