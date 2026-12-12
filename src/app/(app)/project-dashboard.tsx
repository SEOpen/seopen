import { ArrowRight, CircleAlert, ExternalLink, Loader, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { ModuleRow, ModuleRows, ModuleView, type AnyDashboardModule } from "@/components/ui/module-card";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { StatusLine } from "@/components/ui/status-line";
import { ModuleTabs } from "@/components/ui/tabs";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { RunList } from "@/components/ui/run-list";
import type { ChangeRow } from "@/components/ui/what-changed";
import { ICONS } from "@/components/shell/nav-links";
import type { NavIconKey } from "@/components/shell/nav-model";
import { watched } from "@/lib/activity";
import { canSeeFixReports, isFree } from "@/lib/billing/gates";
import { rules } from "@/plan-policy/rules";
import { loadBillingWorkspace, projectActionRefusal } from "@/lib/billing/workspace";
import { newerFailed, type CheckFailure } from "@/lib/check-failure";
import { trackedPlaceName } from "@/lib/dataforseo/locations";
import { listCompetitors, type Project } from "@/lib/projects";
import { zonedJobTime } from "@/lib/schedule";
import { cn } from "@/lib/utils";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { AutoRefresh } from "@/modules/audit/components/auto-refresh";
import { alertCounts, listAlerts } from "@/modules/alerts/queries";
import type { AuditDashboardData } from "@/modules/audit/dashboard";
import { fixResultLines, fixSummary, listFixes } from "@/modules/fixes/queries";
import { loadRuns } from "./activity-load";
import { statusCounts } from "@/modules/ai/action-list";
import { getAiActions } from "@/modules/ai/data";
import { indexingView } from "@/modules/indexing/data";
import { buildAttention } from "./attention";
import { ClicksPanel } from "./clicks-panel";
import { buildHeadlines, HEADLINE_MODULES, scheduleRows, waitingEmpty } from "./dashboard-headlines";
import { LOAD_TIMEOUT_MS, loadFailures, loadModules, withFailures, withTimeout } from "./dashboard-load";
import { loadPanel } from "./dashboard-panel";
import { AttentionRows, FirstResults, ScheduleList } from "./home-parts";
import { KeywordsView } from "./overview-keywords";
import { MODULES_WITH_A_VIEW, viewTabs, type OverviewView } from "./overview-views";
import { PanelKeywordsTable } from "./panel-keywords";

const PLANS_HREF = rules.plansHref ?? "/";
/** A list of modules, parted into what the plan includes and what it doesn't (`rules.planIncludes`). */
const splitByPlan = <T extends { id: string }>(modules: T[], ws: Parameters<typeof rules.planIncludes>[0]) => ({
  included: modules.filter((m) => rules.planIncludes(ws, m.id)),
  onStarter: modules.filter((m) => !rules.planIncludes(ws, m.id)),
});

/** Each module's panel carries the icon its sidebar row has, so a number is found by the same mark in both places. */
const MODULE_ICON: Record<string, NavIconKey> = { google: "gsc", ga4: "ga4", rank: "rank", audit: "audit", ai: "ai", local: "local", backlinks: "backlinks", domains: "domains", fixes: "fixes", keywords: "keywords" };
const moduleIcon = (id: string): LucideIcon | undefined => (MODULE_ICON[id] ? ICONS[MODULE_ICON[id]] : undefined);

const linkFocus = "rounded-sm focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";
const inlineLink = cn("underline-offset-3 hover:underline", linkFocus);

/**
 * One project's Overview, at /projects/[id], and at / when the workspace has only this project. It
 * answers three questions, top to bottom: what is running (and what runs on its own, and when), what
 * needs attention (a short list, each with one next action), and what changed (the sentence, its
 * figures, the clicks chart and what the fixes did). A row per module with data follows.
 *
 * `view` is a tab under the title (`overview-views.ts`): the board, or one module's numbers on this page.
 * A module with a view has no panel on the board.
 */
export async function ProjectDashboard({ project, view = "overview" }: { project: Project; view?: OverviewView }) {
  const comps = await listCompetitors(projectScope(project));
  return (
    <>
      <PageHeader
        title="Overview"
        description={
          <StatusLine
            className="mb-0"
            items={[
              <a
                key="site"
                href={`https://${project.domain}`}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${project.domain} (opens in a new tab)`}
                className={cn("inline-flex min-h-6 items-center gap-1 align-middle text-accent underline-offset-3 hover:underline", linkFocus)}
              >
                {project.domain}
                <ExternalLink aria-hidden className="size-3" strokeWidth={1.5} />
              </a>,
              `Rankings searched from ${trackedPlaceName(project)}`,
              <Link key="competitors" href="/competitors" className={cn("underline-offset-3 hover:text-fg hover:underline", linkFocus)}>
                {comps.length} competitor{comps.length === 1 ? "" : "s"}
              </Link>,
            ]}
          />
        }
      />
      <ModuleTabs tabs={viewTabs(project.id)} param="view" />
      {view === "keywords" ? (
        <Suspense fallback={<PageSkeleton header={false} shape="report" label="Loading keywords" />}>
          <KeywordsView project={project} />
        </Suspense>
      ) : (
        <Suspense fallback={<PageSkeleton header={false} shape="home" label="Loading overview" />}>
          <Modules project={project} />
        </Suspense>
      )}
    </>
  );
}

/** Runs every module's loader in parallel, then lays out the page. */
async function Modules({ project }: { project: Project }) {
  const timeZone = await currentTimeZone();
  const scope = projectScope(project);
  // A list that can't be read says nothing, so one slow table can't take the page.
  const guarded = <T,>(what: string, read: () => Promise<T>, fallback: T) =>
    withTimeout(read(), LOAD_TIMEOUT_MS).catch((err) => {
      console.error(`[dashboard] couldn't read ${what} for project ${project.id}`, err);
      return fallback;
    });
  const [loadedResults, failures, panel, runs, openAlerts, alertTotals, topFixes] = await Promise.all([
    loadModules(project),
    loadFailures([project], timeZone),
    loadPanel(project),
    loadRuns(project),
    guarded("open alerts", () => listAlerts(scope, { status: "open", limit: 8 }), []),
    guarded("alert counts", () => alertCounts(scope), { open: 0, total: 0 }),
    guarded("the top fixes", () => listFixes(scope, { status: ["open"], notSource: "manual" }, 3), { total: 0, rows: [] }),
  ]);
  const results = withFailures(loadedResults, failures.get(project.id));

  const loaded: { module: AnyDashboardModule; data: unknown; note?: string }[] = [];
  const looking: { module: AnyDashboardModule; failure: CheckFailure }[] = [];
  const failed: { module: AnyDashboardModule; slow: boolean }[] = [];
  const empty: AnyDashboardModule[] = [];
  const waiting: { module: AnyDashboardModule; text: string }[] = [];
  for (const r of results) {
    if (r.status === "failed") {
      failed.push({ module: r.module, slow: r.slow });
      continue;
    }
    if (r.lastRunFailed) looking.push({ module: r.module, failure: r.lastRunFailed });
    if (r.status === "ok") loaded.push({ module: r.module, data: r.data, note: r.lastRunFailed && newerFailed(r.lastRunFailed) });
    // A source that tried and failed is neither unset nor waiting: the row under the sentence says so.
    else if (r.lastRunFailed) continue;
    else if (r.waiting) waiting.push({ module: r.module, text: r.waiting });
    else empty.push(r.module);
  }

  const nothingYet = loaded.length === 0 && failed.length === 0 && looking.length === 0;
  // With something waiting for its first results, that is the news; the setup line follows it.
  const first = nothingYet && waiting.length === 0 ? empty[0] : undefined;
  // The figures say these modules' states themselves, so the lists below don't repeat them.
  const outsideHeadlines = ({ id }: AnyDashboardModule) => nothingYet || !HEADLINE_MODULES.has(id);
  const waitingRows = waiting.filter(({ module }) => outsideHeadlines(module));
  // Asked always: the closing line mustn't promise Free the daily and weekly checks it doesn't run, nor the notice what's coming,
  // and Free is told what Starter adds rather than offered setup it would refuse.
  const billing = await loadBillingWorkspace(project.workspaceId);
  const free = isFree(billing);
  const { included: notSetUp, onStarter } = splitByPlan((first ? empty.slice(1) : empty).filter(outsideHeadlines), billing);
  const headlines = nothingYet ? null : buildHeadlines(results, { gscConnected: !!project.gscProperty, free });
  // Asked only when the page is about to offer setup, which a locked project would refuse.
  const locked = first ? !!(await projectActionRefusal(projectScope(project))) : false;
  const schedule = scheduleRows(results, timeZone, { free, searchConsole: !!project.gscProperty });
  const auditData = loaded.find(({ module }) => module.id === "audit")?.data as AuditDashboardData | undefined;
  // Each is asked only where its own page would show it: what the fixes did is on paid plans, the indexing list
  // needs Search Console connected and on the plan, and AI visibility actions need AI visibility on the plan.
  const [fixResults, toIndex, openAiActions] = await Promise.all([
    canSeeFixReports(billing) ? guarded("what the fixes did", () => fixResultLines(scope), []) : [],
    project.gscProperty && rules.planIncludes(billing, "google") ? guarded("pages to request indexing for", async () => (await indexingView(scope)).toRequest.length, 0) : 0,
    rules.planIncludes(billing, "ai") ? guarded("open AI visibility actions", async () => statusCounts((await getAiActions(project)).prompts).open, 0) : 0,
  ]);
  const attention = buildAttention({
    failed: looking.map(({ module, failure }) => ({ id: module.id, label: module.label, failure })),
    alerts: { open: openAlerts.map((a) => ({ id: a.id, title: a.title, detail: a.detail, urgent: a.urgent, href: `/projects/${project.id}/alerts/${a.id}` })), total: alertTotals.open, href: `/projects/${project.id}/alerts` },
    errorsUp: auditData?.changes?.errors ?? null,
    fixes: { top: topFixes.rows.map((f) => fixSummary(f)).map((f) => ({ id: f.id, title: f.title, path: f.path, issue: f.issue })), total: topFixes.total },
    toIndex,
    aiActions: openAiActions,
    // Before anything is set up the first-run panel offers Search Console itself.
    searchConsoleConnected: !!project.gscProperty || nothingYet,
  });
  const working = watched(runs).length > 0;
  // A crawl in flight counts as loaded data with no finished crawl behind it, so "nothing yet" alone
  // misses the commonest first run: guided setup starts a crawl by default. This asks for a finished result.
  const hasResults = loaded.some(({ module, data }) => !(module.id === "audit" && !(data as AuditDashboardData).latest));
  const firstRun = !hasResults && runs.length > 0;
  const notice = nothingYet && waiting.length > 0 ? waitingEmpty(project.name, { free, modules: waiting.map(({ module: m }) => m.label), time: zonedJobTime("06:00", timeZone) }) : null;
  // A crawl in flight keeps the page fresh, as Site audit does, so its count moves and its results replace it when it ends.
  const crawling = loaded.some(({ module, data }) => module.id === "audit" && !!(data as AuditDashboardData).running);
  // A module with a view of its own is read there in full, so it has no panel here.
  const panels = loaded.filter(({ module }) => !MODULES_WITH_A_VIEW.has(module.id));

  return (
    <>
      {/* Work in flight keeps the page fresh: a crawl's count moves every few seconds, the other checks' every half minute or so. */}
      {(crawling || working) && <AutoRefresh seconds={crawling ? 10 : 30} />}

      <div className="flex flex-col gap-4">
        {runs.length > 0 && (
          <Panel title={working ? "Running now" : "Checks that need a look"} icon={working ? Loader : CircleAlert} flush>
            <RunList runs={runs} now={new Date()} compact className="border-t border-line-soft px-5" />
            {firstRun && (
              <div className="border-t border-line-soft px-5 pb-4">
                <FirstResults runs={runs} />
              </div>
            )}
          </Panel>
        )}
      {notice && (
        <div>
          <EmptyState
            title={notice.title}
            description={notice.description}
            action={
              free && (
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href="/audit" prefetch={false}>
                    Run a site audit
                  </ButtonLink>
                  <ButtonLink href="/gsc" variant="secondary">
                    Connect Search Console
                  </ButtonLink>
                </div>
              )
            }
          />
        </div>
      )}
      {first && (
        <div>
          <EmptyState
            title={`Nothing to show for ${project.name} yet`}
            description={
              locked
                ? "Each module adds its numbers here once it has data. This project is read-only, so nothing can be set up until your plan covers it."
                : free
                  ? "Each module adds its numbers here once it has data. Start with a site audit, or connect Search Console to see what people search for."
                  : "Each module adds its numbers here once it has data. Guided setup suggests competitors, keywords and AI prompts for you to tick, or set up one module yourself."
            }
            action={
              locked ? (
                <Badge>Read-only</Badge>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <ButtonLink href={free ? "/audit" : `/projects/${project.id}/setup`} prefetch={false}>
                    {free ? "Run a site audit" : "Start guided setup"}
                  </ButtonLink>
                  <ButtonLink href={free ? "/gsc" : first.setup.href} variant="secondary">
                    {free ? "Connect Search Console" : `Set up ${first.label}`}
                  </ButtonLink>
                </div>
              )
            }
          />
        </div>
      )}

        {headlines && hasResults && (
          <Briefing sentence={headlines.sentence}>
            {headlines.figures.map((f) => (
              <FigureView key={f.id} data={f} />
            ))}
          </Briefing>
        )}

        {((headlines && hasResults) || attention.items.length > 0) && (
          <div className="grid gap-4 @5xl/main:grid-cols-3">
            {headlines && hasResults && (
              <Panel className="@5xl/main:col-span-2" bodyClassName="pt-4!">
                {panel.clicks && panel.clicks.days.length > 1 ? <ClicksPanel history={panel.clicks} /> : <NoClicks row={headlines.rows.find((r) => r.key === "clicks")} />}
              </Panel>
            )}
            <Panel title="Needs attention" icon={CircleAlert} meta={attention.items.length ? "most urgent first" : undefined} flush className={cn(!(headlines && hasResults) && "@5xl/main:col-span-3")}>
              <AttentionRows items={attention.items} more={attention.more} />
            </Panel>
          </div>
        )}

        {headlines && hasResults && panel.keywords && (
          <Panel bodyClassName="pt-4!">
            <PanelKeywordsTable data={panel.keywords} />
          </Panel>
        )}

        {headlines && hasResults && fixResults.length > 0 && (
          <Panel title="What your fixes did" icon={ICONS.fixes} href="/fixes/done" hrefLabel="Every fix">
            <ul className="flex max-w-[80ch] flex-col gap-1.5 text-sm text-secondary">
              {fixResults.slice(0, 3).map((line) => (
                <li key={line.sentence}>{line.sentence}</li>
              ))}
            </ul>
          </Panel>
        )}

        {headlines && hasResults && panels.length > 0 && (
          <div className="grid gap-4 @4xl/main:grid-cols-2">
            {panels.map(({ module, data, note }) => (
              <ModuleView key={module.id} module={module} data={data} note={note} icon={moduleIcon(module.id)} />
            ))}
          </div>
        )}
      </div>

      {waitingRows.length > 0 && (
        <ModuleRows title={free ? "Set up, not checked on Free" : "Waiting for first results"}>
          {waitingRows.map(({ module: m, text }) => (
            <ModuleRow key={m.id} label={m.label} text={text} href={m.href} action="View" />
          ))}
        </ModuleRows>
      )}
      {failed.length > 0 && (
        <ModuleRows title="Couldn't load">
          {failed.map(({ module: m, slow }) => (
            <ModuleRow
              key={m.id}
              label={m.label}
              text={slow ? "took too long to load" : "couldn't load its data (the server log has the error)"}
              href={m.href}
              action="View"
              tone="bad"
              extra={<RetryButton />}
            />
          ))}
        </ModuleRows>
      )}
      {notSetUp.length > 0 && <NotSetUp modules={notSetUp} title={first ? "Also available" : "Not set up yet"} setupHref={first || free ? null : `/projects/${project.id}/setup`} />}
      {onStarter.length > 0 && <OnStarter modules={onStarter} />}
      {schedule.length > 0 && <ScheduleList rows={schedule} />}
      {runs.length === 0 && schedule.length === 0 && <p className="mt-6 text-xs text-muted">Nothing is running yet. Checks start as each part of the project is set up.</p>}
    </>
  );
}

/** What isn't set up, as one line: a name is a link to where it starts. */
function NotSetUp({ modules, title, setupHref }: { modules: AnyDashboardModule[]; title: string; setupHref: string | null }) {
  return (
    <p className="mt-8 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-secondary">
      <span>
        {title}:{" "}
        {modules.map((m, i) => (
          <Fragment key={m.id}>
            {i > 0 && ", "}
            <Link href={m.setup.href} className={cn("text-fg", inlineLink)}>
              {m.label}
            </Link>
          </Fragment>
        ))}
        .
      </span>
      {setupHref && (
        <Link href={setupHref} prefetch={false} className={cn("inline-flex min-h-6 items-center gap-1 text-xs font-medium text-accent", inlineLink)}>
          Guided setup
          <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
        </Link>
      )}
    </p>
  );
}

/** What Starter adds, on Free: named, not linked to setup that Free would refuse, with the way to the plans. */
function OnStarter({ modules }: { modules: AnyDashboardModule[] }) {
  return (
    <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-secondary">
      <span>On Starter: {modules.map((m) => m.label).join(", ")}.</span>
      <Link href={PLANS_HREF} className={cn("inline-flex min-h-6 items-center gap-1 text-xs font-medium text-accent", inlineLink)}>
        See plans
        <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
      </Link>
    </p>
  );
}

/** The chart's place when Search Console has nothing to draw: the row's reason, and where to fix it. */
function NoClicks({ row }: { row?: ChangeRow }) {
  return (
    <section aria-label="Clicks from Google">
      <h2 className="text-[15px] font-medium">Clicks from Google</h2>
      {row?.state === "empty" ? (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-secondary">
          <span className={cn(row.tone === "bad" && "text-bad")}>{row.text}.</span>
          <Link href={row.href} className={cn("inline-flex min-h-6 items-center gap-1 text-xs font-medium text-accent", inlineLink)}>
            {row.action}
            <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
          </Link>
        </p>
      ) : (
        <p className="mt-2 text-sm text-secondary">The chart starts once a second day has synced.</p>
      )}
    </section>
  );
}
