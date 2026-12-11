import type { ReactNode } from "react";
import { readFailures } from "@/app/(app)/dashboard-load";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { CheckFailureCallout } from "@/components/ui/check-failure-callout";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { RunPanel } from "@/components/ui/run-panel";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { Trend } from "@/components/ui/trend";
import { chooseChart } from "@/lib/chart-rule";
import { withoutTone } from "@/lib/check-failure";
import { formatDay } from "@/lib/format";
import type { ScheduledJob } from "@/lib/job-schedule";
import { getCurrentProject, type Project } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { connectionsHref } from "@/modules/analytics-source/links";
import { AnalyticsTabs } from "@/modules/analytics-source/ui/analytics-tabs";
import { ConnectionsLink } from "@/modules/analytics-source/ui/connections-link";
import { syncRuns } from "@/modules/google/activity";
import { ga4DataRange, ga4Series, ga4Totals, landingPagesJoined } from "@/modules/google/data";
import { analyticsFailures } from "@/modules/google/failure";
import { analyticsFigures, analyticsSentence, comparesFairly, earlierLabel, earlierPeriod, landingPageColumns } from "@/modules/google/ga4-brief";
import { AiAssistantsSection } from "@/modules/google/ui/ai-assistants";
import { parsePeriod, PeriodControls, periodsFor } from "@/modules/google/ui/period";
import { getConnection, syncsWords, type Connection } from "@/modules/google/ui/status";
import { alignCompare } from "@/modules/google/windowing";
import { plausibleOpen } from "@/modules/plausible/gate";
import { getPlausibleConnection, PlausibleNotices } from "@/modules/plausible/ui/panel";
import { getPosthogConnection, PosthogNotices, posthogProjectName } from "@/modules/posthog/ui/panel";
import { umamiOpen } from "@/modules/umami/gate";
import { getUmamiConnection, UmamiNotices, umamiSiteName } from "@/modules/umami/ui/panel";

export const metadata = { title: "Analytics" };

const DESCRIPTION = "Visits that arrive from search engines, by the page they land on, beside Search Console's numbers for the same page.";

/** The sync job of each Analytics source, for when the status line says the next one is. */
const SYNC_JOB: Record<"ga4" | "posthog" | "plausible" | "umami", ScheduledJob> = { ga4: "google.ga4.sync", posthog: "posthog.sync", plausible: "plausible.sync", umami: "umami.sync" };

/** A project reading from GA4 stops updating when Google is disconnected or refuses SEOpen's access, so that's said before the numbers. */
function GoogleNotice({ connection, project }: { connection: Connection; project: Project }) {
  if (connection.state === "not_connected") return <DisconnectedNotice name="Google" href="/api/google/connect" link="Connect Search Console and Analytics" project={project} />;
  if (connection.state !== "reauth") return null;
  return (
    <div className="mb-4">
      <Callout tone="bad" title="Reconnect Google">
        Google stopped accepting SEOpen&apos;s access for {connection.account.email}, so GA4 syncs are paused.{" "}
        <a href="/api/google/connect" className="text-accent hover:underline">
          Reconnect
        </a>
      </Callout>
    </div>
  );
}

/** Saved numbers stay on the page after a disconnect, so it says they've stopped. `href` is a one-click connect where the source has one. */
function DisconnectedNotice({ name, href, link, project }: { name: string; href?: string; link?: string; project: Project }) {
  return (
    <div className="mb-4">
      <Callout tone="warn" title={`${name} is disconnected`}>
        Nothing new syncs, and any numbers here were saved before. Stop using it in <ConnectionsLink projectId={project.id} anchor="sync" /> to delete them, or connect again
        {href && link ? (
          <>
            :{" "}
            <a href={href} className="text-accent hover:underline">
              {link}
            </a>
          </>
        ) : (
          " there."
        )}
      </Callout>
    </div>
  );
}

export default async function Ga4Page({ searchParams }: PageProps<"/analytics">) {
  const sp = await searchParams;
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const [connection, posthog, plausible, umami, workspace, timeZone] = await Promise.all([getConnection(), getPosthogConnection(), getPlausibleConnection(), getUmamiConnection(), currentWorkspace(), currentTimeZone()]);
  const canUsePlausible = plausibleOpen(workspace);
  const canUseUmami = umamiOpen(workspace);
  const onPosthog = !!project.posthogProject;
  const onPlausible = !!project.plausibleSite;
  const onUmami = !!project.umamiSite;
  const onGa4 = !!project.ga4Property && !onPosthog && !onPlausible && !onUmami;
  // A PostHog connect comes back to this page (?posthog_connected=1 or ?posthog_error=), whichever state the project is in.
  const posthogNotices = <PosthogNotices project={project} connection={posthog} sp={sp} />;
  const plausibleNotices = canUsePlausible && <PlausibleNotices project={project} connection={plausible} />;
  const umamiNotices = canUseUmami && <UmamiNotices project={project} connection={umami} />;
  // The sources this workspace is offered: Plausible and Umami only where they're open.
  const offered = ["GA4", "PostHog", ...(canUsePlausible ? ["Plausible"] : []), ...(canUseUmami ? ["Umami"] : [])];
  const offeredList = offered.length > 2 ? `${offered.slice(0, -1).join(", ")} or ${offered.at(-1)}` : offered.join(" or ");

  // A project's Analytics comes from GA4, PostHog, Plausible or Umami. With none, say which are on offer and where one is picked.
  if (!project.ga4Property && !project.posthogProject && !project.plausibleSite && !project.umamiSite) {
    return (
      <>
        <PageHeader title="Analytics" description={DESCRIPTION} />
        <AnalyticsTabs />
        {posthogNotices}
        {plausibleNotices}
        {umamiNotices}
        <EmptyState
          title={`No analytics source for ${project.name} yet`}
          description={`Organic search sessions can come from ${offeredList}, matched with Search Console by landing page. Pick one source for this project.`}
          action={
            <ButtonLink href={connectionsHref(project.id)} prefetch={false}>
              Pick a source
            </ButtonLink>
          }
        />
      </>
    );
  }

  const [posthogName, umamiName] = await Promise.all([onPosthog ? posthogProjectName(project) : null, onUmami ? umamiSiteName(project) : null]);
  const source = onUmami ? (umamiName ? `${umamiName} in Umami` : "Umami") : onPlausible ? `${project.plausibleSite} in Plausible` : onPosthog ? (posthogName ? `${posthogName} in PostHog` : "PostHog") : "Google Analytics";
  const sourceName = onUmami ? "Umami" : onPlausible ? "Plausible" : onPosthog ? "PostHog" : "GA4";
  const sourceKey = onUmami ? ("umami" as const) : onPlausible ? ("plausible" as const) : onPosthog ? ("posthog" as const) : ("ga4" as const);
  const notices = (
    <>
      {onGa4 && <GoogleNotice connection={connection} project={project} />}
      {onPosthog && (posthog.state === "not_connected" || posthog.state === "not_configured") && <DisconnectedNotice name="PostHog" project={project} />}
      {posthogNotices}
      {plausibleNotices}
      {umamiNotices}
    </>
  );
  const [data, runs] = await Promise.all([ga4DataRange(projectScope(project)), syncRuns(project)]);
  // What the numbers are from and when they are next brought up to date; the sync card itself is in Settings > Connections.
  const status = (last?: string): ReactNode => (
    <>
      <StatusLine items={[`Organic search sessions from ${source}`, last && `Data to ${formatDay(last)}`, syncsWords(SYNC_JOB[sourceKey], timeZone), <ConnectionsLink key="c" projectId={project.id} anchor="sync" />]} />
      {/* A sync is marked slow, so the panel says it is running and doesn't refresh the page while it does. */}
      <RunPanel runs={runs.filter((r) => r.id === "sync:analytics")} now={new Date()} />
    </>
  );
  if (!data) {
    return (
      <>
        <PageHeader title="Analytics" description={DESCRIPTION} />
        <AnalyticsTabs />
        {status()}
        {notices}
        <EmptyState
          title={`No ${sourceName} data yet`}
          description={`The first sync pulls the last few days, then fills in 16 months of organic landing pages.${onPosthog || onPlausible || onUmami ? ` Sessions from search engines appear once ${sourceName} has some.` : ""}`}
        />
      </>
    );
  }

  const choice = parsePeriod(sp);
  const periods = periodsFor(choice, data);
  const [cur, prev, series, prevSeries, pages, failures] = await Promise.all([
    ga4Totals(projectScope(project), periods.current),
    periods.previous ? ga4Totals(projectScope(project), periods.previous) : null,
    ga4Series(projectScope(project), periods.current),
    periods.previous ? ga4Series(projectScope(project), periods.previous) : [],
    landingPagesJoined(projectScope(project), periods.current, periods.previous),
    // As on Overview, missing this is better than losing the page.
    readFailures("ga4", () => analyticsFailures([project], timeZone)),
  ]);
  // The same signal Overview and All projects read. A failed sync or a reconnect says itself in the notices above and in the Sync card in Settings > Connections.
  const stopped = failures.get(project.id)?.kind === "stopped" ? failures.get(project.id)! : null;
  const brief = { source: sourceKey, periods, compare: choice.compare, first: data.first, current: cur, previous: prev, pages: pages.length };

  const chart = alignCompare(series, prevSeries, periods, ["sessions"], { zero: ["sessions"], first: data.first });
  const points = chart.map((r) => ({ date: r.date, value: r.sessions }));
  const charted = ["line", "columns"].includes(chooseChart(points, { counts: true }).kind);

  return (
    <>
      <PageHeader
        title="Analytics"
        description={DESCRIPTION}
        // Only the choices themselves, so a range link doesn't carry anything else along from the URL.
        actions={<PeriodControls path="/analytics" sp={{ days: String(choice.days), compare: choice.compare }} choice={choice} />}
      />
      <AnalyticsTabs />
      {status(data.last)}
      {notices}
      {stopped && <CheckFailureCallout title={`No ${sourceName} data since ${stopped.since}`} reason={stopped.reason} from={`The numbers below end on ${stopped.since}.`} />}
      <Briefing sentence={analyticsSentence(brief)}>
        {analyticsFigures(brief).map((f) => (
          <FigureView key={f.id} data={f.state === "value" ? { ...f, delta: withoutTone(f.delta, stopped) } : f} />
        ))}
      </Briefing>

      <Section
        title="Landing pages"
        description={`${onPlausible ? "Plausible's visits on its Organic Search channel (any search site it knows, plus links tagged with the medium organic), shown as sessions" : onUmami ? "Umami's visits that arrived from a search site (Google, Bing, DuckDuckGo, Ecosia, Yandex, Baidu, Brave Search or MSN), shown as sessions" : `${sourceName} organic sessions`} per landing page, with Search Console's clicks, impressions, CTR and position for the same URL. Pages with sessions but no Search Console row usually come from Bing, DuckDuckGo or other engines.`}
      >
        {pages.length === 0 ? (
          <p className="text-sm text-secondary">No landing page had an organic session in this period.</p>
        ) : (
          <DataTable
            filename={`${project.domain}-landing-pages`}
            initialSort={{ key: "sessions", desc: true }}
            pageSize={25}
            columns={landingPageColumns(pages, { source: brief.source, compare: comparesFairly(periods, data.first) })}
            // A page Search Console has no row for still opens on its own address.
            rows={pages.map((p) => ({ ...p, gscPage: p.gscPage ?? p.url }))}
          />
        )}
      </Section>

      <AiAssistantsSection project={project} period={periods.current} organic={cur.sessions} />

      <Section title="Organic sessions" description={periods.previous && charted ? `Lined up day for day with ${earlierPeriod(choice.compare, periods)}.` : undefined}>
        <Trend
          points={points}
          previous={periods.previous ? chart.map((r) => ({ date: r.date, value: r.prev_sessions })) : undefined}
          label="Organic sessions"
          previousLabel={earlierLabel(choice.compare, periods)}
          counts
          noun="day"
        />
      </Section>
    </>
  );
}
