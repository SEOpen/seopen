import { ArrowRight, ExternalLink } from "lucide-react";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { ModuleRow, ModuleRows, ModuleView, type AnyDashboardModule } from "@/components/ui/module-card";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { RetryButton } from "@/components/ui/retry-button";
import { RunList } from "@/components/ui/run-list";
import { Section } from "@/components/ui/section";
import { WhatChanged, type ChangeRow } from "@/components/ui/what-changed";
import { inFlight, type RunReading, type ScheduleReading } from "@/lib/activity";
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
import { buildAttention, type AttentionItem } from "./attention";
import { ClicksPanel } from "./clicks-panel";
import { buildHeadlines, HEADLINE_MODULES, scheduleRows, waitingEmpty } from "./dashboard-headlines";
import { LOAD_TIMEOUT_MS, loadFailures, loadModules, withFailures, withTimeout } from "./dashboard-load";
import { loadPanel } from "./dashboard-panel";
import { PanelKeywordsTable } from "./panel-keywords";

const PLANS_HREF = rules.plansHref ?? "/";
/** A list of modules, parted into what the plan includes and what it doesn't (`rules.planIncludes`). */
const splitByPlan = <T extends { id: string }>(modules: T[], ws: Parameters<typeof rules.planIncludes>[0]) => ({
  included: modules.filter((m) => rules.planIncludes(ws, m.id)),
  onStarter: modules.filter((m) => !rules.planIncludes(ws, m.id)),
});

const linkFocus = "rounded-sm focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";
const inlineLink = cn("underline-offset-3 hover:underline", linkFocus);

/**
 * One project's Overview, at /projects/[id], and at / when the workspace has only this project. It
 * answers three questions, top to bottom: what is running (and what runs on its own, and when), what
 * needs attention (a short list, each with one next action), and what changed (the sentence, its
 * figures, the clicks chart and what the fixes did). A row per module with data follows.
 */
export async function ProjectDashboard({ project }: { project: Project }) {
  const comps = await listCompetitors(projectScope(project));
  return (
    <>
      <PageHeader
        title="Overview"
        description={
          <>
            {project.name !== project.domain && <>{project.name} · </>}
            <a
              href={`https://${project.domain}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${project.domain} (opens in a new tab)`}
              className={cn("inline-flex min-h-6 items-center gap-1 align-middle text-accent underline-offset-3 hover:underline", linkFocus)}
            >
              {project.domain}
              <ExternalLink aria-hidden className="size-3" strokeWidth={1.5} />
            </a>{" "}
            · {trackedPlaceName(project)} · {comps.length} competitor{comps.length === 1 ? "" : "s"}
          </>
        }
      />
      <Suspense fallback={<PageSkeleton header={false} label="Loading overview" />}>
        <Modules project={project} />
      </Suspense>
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
  const attention = buildAttention({
    failed: looking.map(({ module, failure }) => ({ id: module.id, label: module.label, failure })),
    alerts: { open: openAlerts.map((a) => ({ id: a.id, title: a.title, detail: a.detail, urgent: a.urgent, href: `/projects/${project.id}/alerts/${a.id}` })), total: alertTotals.open, href: `/projects/${project.id}/alerts` },
    newErrors: auditData?.changes?.errors ?? null,
    fixes: { top: topFixes.rows.map((f) => fixSummary(f)).map((f) => ({ id: f.id, title: f.title, path: f.path, issue: f.issue })), total: topFixes.total },
    // Before anything is set up the first-run panel offers Search Console itself.
    searchConsoleConnected: !!project.gscProperty || nothingYet,
  });
  // What the fixes did is on paid plans, as it is on the Fixes page.
  const fixResults = canSeeFixReports(billing) ? await guarded("what the fixes did", () => fixResultLines(scope), []) : [];
  const working = inFlight(runs).length > 0;
  const notice = nothingYet && waiting.length > 0 ? waitingEmpty(project.name, { free, modules: waiting.map(({ module: m }) => m.label), time: zonedJobTime("06:00", timeZone) }) : null;
  // A crawl in flight keeps the page fresh, as Site audit does, so its count moves and its results replace it when it ends.
  const crawling = loaded.some(({ module, data }) => module.id === "audit" && !!(data as AuditDashboardData).running);

  return (
    <>
      {/* Work in flight keeps the page fresh: a crawl's count moves every few seconds, the other checks' every half minute or so. */}
      {(crawling || working) && <AutoRefresh seconds={crawling ? 10 : 30} />}

      <Section title="What's running" className="mt-0">
        {runs.length > 0 ? (
          <RunList runs={runs} now={new Date()} className="border-y border-line-soft" />
        ) : (
          <p className="text-sm text-secondary">{schedule.length ? "Nothing is running right now." : "Nothing is running yet. Checks start as each part of the project is set up."}</p>
        )}
        {nothingYet && working && <FirstResults runs={runs} />}
        {schedule.length > 0 && <ScheduleList rows={schedule} />}
      </Section>

      {notice && (
        <div className="mt-8">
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
        <div className="mt-8">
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

      {(headlines || attention.items.length > 0) && (
        <Section title="What needs attention" description={attention.items.length ? "Most urgent first. Each has one next step." : undefined}>
          {attention.items.length > 0 ? <AttentionList items={attention.items} more={attention.more} /> : <p className="text-sm text-secondary">Nothing needs attention right now.</p>}
        </Section>
      )}

      {headlines && (
        <Section title="What changed" description="Each number against its own baseline, which its caption names.">
          <Briefing sentence={headlines.sentence} className="mb-7">
            {headlines.figures.map((f) => (
              <FigureView key={f.id} data={f} />
            ))}
          </Briefing>
          <div className="module-rail">
            {panel.clicks && panel.clicks.days.length > 1 ? <ClicksPanel history={panel.clicks} /> : <NoClicks row={headlines.rows.find((r) => r.key === "clicks")} />}
            {/* The figures already say why a module has no number, so the rail lists only what moved. */}
            <WhatChanged rows={headlines.rows.filter((r) => r.state === "value")} also={headlines.also} />
          </div>
          {fixResults.length > 0 && (
            <div className="mt-8">
              <h3 className="text-[15px] font-medium">What your fixes did</h3>
              <ul className="mt-2 flex max-w-[69ch] flex-col gap-1.5 text-sm text-secondary">
                {fixResults.slice(0, 3).map((line) => (
                  <li key={line.sentence}>{line.sentence}</li>
                ))}
              </ul>
              <Link href="/fixes?status=done" className={cn("mt-2 inline-flex min-h-6 items-center gap-1 text-xs font-medium text-accent", inlineLink)}>
                Every fix and its result
                <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
              </Link>
            </div>
          )}
          {panel.keywords && <PanelKeywordsTable data={panel.keywords} className="mt-8" />}
        </Section>
      )}

      {headlines && loaded.length > 0 && (
        <Section title="By module" description="Each part of the project, with what its numbers cover.">
          {/* One column of rows at their own height, a hairline between them, no boxes. */}
          <div className="divide-y divide-line border-t border-line">
            {loaded.map(({ module, data, note }) => (
              <ModuleView key={module.id} module={module} data={data} note={note} />
            ))}
          </div>
        </Section>
      )}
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
    </>
  );
}

/** What each first check brings when it finishes, so a new project's home says what to expect, not only that work is under way. */
const LANDS: readonly { id: string; text: string }[] = [
  { id: "audit", text: "your health score and the issues worth fixing, on Site audit and Fixes" },
  { id: "rank", text: "where each tracked keyword ranks on Google, on Rankings" },
  { id: "ai", text: "which AI assistants name you and cite you, on AI visibility" },
  { id: "local", text: "where your listing ranks across the map, on Local SEO" },
  { id: "sync", text: "your clicks, impressions and queries, on Search Console and Analytics" },
];

/** On a new project: what the checks now running will show, in the order they are listed above. */
function FirstResults({ runs }: { runs: readonly RunReading[] }) {
  const lands = LANDS.filter((l) => runs.some((r) => r.id === l.id || r.id.startsWith(`${l.id}:`)));
  if (!lands.length) return null;
  return (
    <div className="mt-4 max-w-[69ch] text-sm text-secondary">
      <p className="font-medium text-fg">When they finish, this page fills in on its own:</p>
      <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
        {lands.map((l) => (
          <li key={l.id}>{l.text}</li>
        ))}
      </ul>
    </div>
  );
}

/** What runs on its own, a row each: its name, when it last brought data in, and when it runs next. */
function ScheduleList({ rows }: { rows: readonly ScheduleReading[] }) {
  return (
    <details className="group mt-4">
      <summary className={cn("flex min-h-6 cursor-pointer list-none items-center gap-1 text-xs font-medium text-accent [&::-webkit-details-marker]:hidden", linkFocus)}>
        <ArrowRight aria-hidden className="size-3.5 transition-transform duration-[120ms] ease-instrument group-open:rotate-90" strokeWidth={1.5} />
        What runs on its own, and when
      </summary>
      <ul className="mt-2 max-w-3xl divide-y divide-line-soft border-y border-line-soft text-sm">
        {rows.map((r) => (
          <li key={r.id} className="grid grid-cols-1 gap-x-4 gap-y-0.5 py-2 @2xl/main:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1.4fr)]">
            <Link href={r.href} className={cn("self-start font-medium", inlineLink)}>
              {r.label}
            </Link>
            <span className="text-secondary">{r.last ?? "Runs quietly, with no record to show"}</span>
            <span className={cn(r.on ? "text-secondary" : "text-muted")}>{r.on ? `Next: ${r.next}` : r.next}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The short list of what needs attention: a title, one line of why, and one action each. */
function AttentionList({ items, more }: { items: readonly AttentionItem[]; more: readonly { label: string; href: string }[] }) {
  return (
    <>
      <ul className="divide-y divide-line-soft border-y border-line-soft">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
            <div className="min-w-0 flex-[1_1_20rem]">
              <p className="flex items-center gap-2 text-sm font-medium [overflow-wrap:anywhere]">
                {/* A dot beside the words, never colour alone. */}
                {item.tone === "bad" && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-bad" />}
                {item.title}
              </p>
              {item.detail && <p className="mt-0.5 line-clamp-2 text-xs text-secondary">{item.detail}</p>}
            </div>
            <ButtonLink href={item.href} prefetch={false} variant="secondary" size="sm" className="shrink-0" aria-label={`${item.action}: ${item.title}`}>
              {item.action}
            </ButtonLink>
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {more.map((m) => (
            <Link key={m.href} href={m.href} prefetch={false} className={cn("inline-flex min-h-6 items-center gap-1 font-medium text-accent", inlineLink)}>
              {m.label}
              <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
            </Link>
          ))}
        </p>
      )}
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
