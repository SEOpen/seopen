import { NoProject } from "@/components/require-project";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { SpendConfirm } from "@/components/ui/spend-confirm";
import { StatusLine } from "@/components/ui/status-line";
import { checkGate } from "@/lib/billing/check-gate";
import { isInternal, limitsFor, showsDollarCosts } from "@/lib/billing/gates";
import { spendState } from "@/lib/billing/spend";
import { pageFailure } from "@/lib/check-failure";
import { CRAWL_CANCELLED } from "@/lib/dataforseo/failure-copy";
import { formatNumber, formatUsd } from "@/lib/format";
import { jobRhythmWords } from "@/lib/job-schedule";
import { getCurrentProject } from "@/lib/projects";
import { mondayJobTime } from "@/lib/schedule";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { setWeekly } from "@/modules/audit/actions";
import { crawlLine, filledColumns, repeatedDays } from "@/modules/audit/brief";
import { AuditTabs } from "@/modules/audit/components/bits";
import { crawlFailureCallout } from "@/modules/audit/components/crawl-failure";
import { CrawlForm } from "@/modules/audit/components/crawl-form";
import { CrawlAction, CrawlRun } from "@/modules/audit/components/crawl-run";
import { activeCrawl, getSettings } from "@/modules/audit/crawl";
import { auditFailure } from "@/modules/audit/failure";
import { listCrawls, resolveCrawl } from "@/modules/audit/queries";
import { SCORE_HELP } from "@/modules/audit/score";
import { estimateCrawlCost } from "@/modules/audit/transform";

export const metadata = { title: "Crawls" };

const CRAWL_PHASE: Record<string, string> = {
  queued: "queued",
  posting: "starting",
  crawling: "running",
  importing: "being imported",
};

const STATUS_WORD: Record<string, string> = {
  queued: "Queued",
  posting: "Starting",
  crawling: "Running",
  importing: "Saving results",
  done: "Finished",
  failed: "Failed",
};

const TRIGGER_WORD: Record<string, string> = { manual: "Started by hand", schedule: "Weekly re-crawl" };

/** Where a crawl is started, the weekly one is switched, and every crawl so far is listed. */
export default async function CrawlsPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);

  const [ws, gate, spend, timeZone, settings, running, { crawl }, history] = await Promise.all([currentWorkspace(), checkGate(project.workspaceId), spendState(project.workspaceId), currentTimeZone(), getSettings(scope), activeCrawl(scope), resolveCrawl(scope), listCrawls(scope, 30)]);
  // The same reading as Overview, so a crawl someone cancelled isn't a failure here either.
  const failure = pageFailure(auditFailure(history[0], project.id, timeZone), gate("audit", project.id));
  const lastFailed = failure ? history[0] : null;
  // Customers' audits are covered by the plan: they see the page limit, not DataForSEO prices.
  const showCost = showsDollarCosts(ws);
  const planPages = limitsFor(ws).auditPages;
  // A refusal the banner doesn't give (this week's Free audit used, a read-only project) shows on the form before a click, not after.
  const startRefusal = spend.refusal ? null : gate("audit", project.id);
  const recrawl = mondayJobTime("05:30", timeZone);
  // The weekly crawl runs with these settings, about 4.33 times a month.
  const weeklyCost = showCost ? formatUsd(estimateCrawlCost(settings) * 4.33) : null;
  // Only what the columns need goes to the browser, so a customer's page never carries a dollar figure.
  const historyRows = history.map((c) => ({
    createdAt: c.createdAt.toISOString(),
    status: c.error === CRAWL_CANCELLED ? "Cancelled" : (STATUS_WORD[c.status] ?? c.status),
    trigger: TRIGGER_WORD[c.trigger] ?? c.trigger,
    pagesCrawled: c.pagesCrawled,
    healthScore: c.healthScore == null ? null : Math.round(c.healthScore),
    errors: c.errors,
    warnings: c.warnings,
    ...(showCost ? { costUsd: c.costUsd } : {}),
  }));
  // Two crawls started on one day can only be told apart by their times.
  const startedFormat = repeatedDays(history.map((c) => c.createdAt), timeZone).size ? ("datetime" as const) : ("date" as const);

  return (
    <>
      <PageHeader title="Crawls" description={`Start a crawl of ${project.domain}, set the weekly re-crawl, and see every crawl so far.`} actions={running && <CrawlAction running={running} />} />
      <AuditTabs />
      <StatusLine
        items={[
          crawl ? `Newest results: ${crawlLine(crawl, timeZone).toLowerCase()}` : "No finished crawl yet",
          settings.weeklyEnabled ? `Re-crawls ${jobRhythmWords("audit.schedule", timeZone)}` : "Weekly re-crawl is off",
          !showCost && Number.isFinite(planPages) && `Up to ${formatNumber(planPages)} pages per crawl on your plan`,
        ]}
      />

      <CrawlRun scope={scope} active={running} />
      {lastFailed && failure && !running && crawlFailureCallout({ newest: lastFailed, failure, crawl, rawErrors: isInternal(ws), timeZone })}

      <div className="module-rail items-start">
        <Card>
          <CardHeader title="New crawl" description={limitsFor(ws).javascript ? "JavaScript rendering is off by default; turn it on only for sites that build their content in the browser." : "The Free plan crawls once a week, without rendering JavaScript."} />
          <CardBody>
            <CrawlForm
              defaultMaxPages={settings.maxPages}
              defaultJs={settings.enableJavascript}
              showCost={showCost}
              planPages={Number.isFinite(planPages) ? planPages : null}
              allowJavascript={limitsFor(ws).javascript}
              // Before any results this is what the page is for, so it runs on one click, as it did for the first crawl,
              // whatever the last one failed with. Once there are numbers to look at it asks first.
              first={!crawl}
              refused={!!spend.refusal}
              disabledReason={
                running
                  ? `A crawl is ${CRAWL_PHASE[running.status] ?? "in progress"}. You can start a new one when it finishes${running.status === "importing" ? "" : ", or stop it above"}.`
                  : startRefusal && !startRefusal.upgradable
                    ? startRefusal.message
                    : null
              }
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Weekly re-crawl" description={`${recrawl.days} at ${recrawl.zoned} with the settings of your last crawl.`} />
          <CardBody>
            <ActionForm action={setWeekly.bind(null, !settings.weeklyEnabled)} className="flex flex-wrap items-center justify-between gap-3">
              <Badge tone={settings.weeklyEnabled ? "good" : "neutral"}>{settings.weeklyEnabled ? "On" : "Off"}</Badge>
              {settings.weeklyEnabled ? (
                <Button size="sm" variant="secondary" type="submit">
                  Turn off
                </Button>
              ) : (
                <SpendConfirm confirmLabel="Turn on" question={`Re-crawl ${recrawl.days} at ${recrawl.zoned}${weeklyCost ? `, about ${weeklyCost} a month` : ""}?`}>
                  {weeklyCost ? `Turn on (≈ ${weeklyCost}/mo)` : "Turn on"}
                </SpendConfirm>
              )}
            </ActionForm>
          </CardBody>
        </Card>
      </div>

      <Section title="Crawl history" description={history.length === 30 ? "The newest 30 crawls." : undefined}>
        {history.length ? (
          <DataTable
            filename="audit-crawls"
            searchable={false}
            pageSize={10}
            columns={filledColumns(
              [
                { key: "createdAt", label: "Started", format: startedFormat },
                { key: "status", label: "Status", format: "badge" as const },
                { key: "trigger", label: "How it started" },
                { key: "pagesCrawled", label: "Pages", format: "number" as const },
                { key: "healthScore", label: "Health", format: "bar" as const, help: SCORE_HELP },
                { key: "errors", label: "Errors", format: "number" as const },
                { key: "warnings", label: "Warnings", format: "number" as const },
                ...(showCost ? [{ key: "costUsd", label: "Cost", format: "usd" as const }] : []),
              ],
              historyRows,
            )}
            rows={historyRows}
          />
        ) : (
          <EmptyState level={3} title="No crawls yet" description="Each crawl is listed here with when it started, how many pages it read and the health score it gave." />
        )}
      </Section>
    </>
  );
}
