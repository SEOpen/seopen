import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Kpi, KpiRow } from "@/components/ui/module-card";
import { Panel } from "@/components/ui/panel";
import { PlanFeature } from "@/components/ui/plan-feature";
import { deltaBetween } from "@/components/ui/what-changed";
import { ICONS } from "@/components/shell/nav-links";
import { loadBillingWorkspace } from "@/lib/billing/workspace";
import { countDeltaFromZero } from "@/lib/brief";
import { formatDay, formatNumber, formatPct } from "@/lib/format";
import type { Project } from "@/lib/projects";
import { cn } from "@/lib/utils";
import { pointsNotConfirmed } from "@/modules/rank/brief";
import { MetricChart } from "@/modules/rank/components/metric-chart";
import { dashboard as rank, type RankDashboardData } from "@/modules/rank/dashboard";
import { pageOneGainUnconfirmed } from "@/modules/rank/metrics";
import { rules } from "@/plan-policy/rules";
import { LOAD_TIMEOUT_MS, withTimeout } from "./dashboard-load";
import { loadPanelKeywords, type PanelKeywords } from "./dashboard-panel";
import { PanelKeywordsTable } from "./panel-keywords";

const notConfirmed = (n: number) => (n ? `${formatNumber(n)} not confirmed` : undefined);

/**
 * The Overview's Keywords view: what Rankings found at its latest check, how that moved over 30 days,
 * and the keywords themselves. Pure, so a test can draw it. With nothing tracked it says how to start
 * (or what the plan adds), and still shows Search Console's top queries when the project has them.
 */
export function KeywordsBoard({ rank: d, waiting, included, keywords }: { rank: RankDashboardData | null; /** Set up and waiting for a first check, in the module's words. */ waiting: string | null; /** Whether the plan has rank tracking. */ included: boolean; keywords: PanelKeywords | null }) {
  // Tracked keywords that were checked once, however long ago: the module's "waiting for the first check" would be wrong beside their positions.
  const checked = keywords?.source === "rank" && keywords.rows.some((r) => r.status !== "Not checked");
  const table = keywords && (
    <Panel bodyClassName="pt-4!">
      <PanelKeywordsTable data={keywords} />
    </Panel>
  );
  return (
    // With nothing tracked, Search Console's queries are the numbers the view has, so they come before the way to start.
    <div className={cn("flex gap-4", d ? "flex-col" : "flex-col-reverse")}>
      {d ? (
        <Panel title="Rankings" icon={ICONS.rank} meta={`${rank.describe(d)} · ${d.previous ? `vs ${formatDay(d.previous.date)}` : "nothing earlier to compare"}`} href="/rank" hrefLabel="Open Rankings">
          <KpiRow>
            {/* Each counts positions no look confirmed, so each says how much, as Rankings does. */}
            <Kpi label="Visibility" value={formatPct(d.latest.visibility)} delta={deltaBetween(d.latest.visibility, d.previous?.visibility, "points")} hint={pointsNotConfirmed(d.latest.visibilityNotConfirmed) || undefined} />
            <Kpi label="Top 3" value={formatNumber(d.latest.top3)} delta={countDeltaFromZero(d.latest.top3, d.previous?.top3)} hint={notConfirmed(d.latest.top3NotConfirmed)} />
            {/* A rise that rests on positions no look confirmed is shown as a count, not as good news. */}
            <Kpi label="On page one" value={`${formatNumber(d.latest.top10)} of ${formatNumber(d.keywords)}`} delta={pageOneGainUnconfirmed(d) ? null : countDeltaFromZero(d.latest.top10, d.previous?.top10)} hint={notConfirmed(d.latest.top10NotConfirmed)} />
            <Kpi label="Tracked position" value={d.latest.avgPosition == null ? "–" : d.latest.avgPosition.toFixed(1)} delta={deltaBetween(d.latest.avgPosition, d.previous?.avgPosition, "decimal", "down", true)} hint={`across ${formatNumber(d.ranking)} that rank`} />
          </KpiRow>
          {d.series.length > 1 && (
            <div className="mt-5">
              <MetricChart
                metrics={[
                  { key: "visibility", label: "Visibility", format: "pct", series: [{ key: "visibility", label: "Visibility" }], data: d.series.map((s) => ({ date: s.date, visibility: s.visibility })) },
                  { key: "avg", label: "Tracked position", format: "position", series: [{ key: "avg", label: "Tracked position" }], data: d.series.map((s) => ({ date: s.date, avg: s.avgPosition })) },
                ]}
              />
            </div>
          )}
          {!d.enabled && <p className="mt-4 text-xs text-muted">The daily check is turned off, so these numbers stay as they are.</p>}
        </Panel>
      ) : !included ? (
        <PlanFeature module="rank" />
      ) : checked ? (
        <EmptyState title="No check in the last 30 days" description="The figures and the trend here read the last 30 days of checks, and there are none. The positions above are the last ones known." action={<ButtonLink href="/rank" variant="secondary">Open Rankings</ButtonLink>} />
      ) : waiting ? (
        <EmptyState title="Waiting for the first check" description={`Rankings: ${waiting}. Its numbers show here once that check ends.`} action={<ButtonLink href="/rank" variant="secondary">Open Rankings</ButtonLink>} />
      ) : (
        <EmptyState title="No keywords tracked yet" description="Track the searches you want to rank for, and this view shows where the site stands on Google for them and how that moves." action={<ButtonLink href={rank.setup.href}>Track keywords</ButtonLink>} />
      )}
      {table}
    </div>
  );
}

/** Reads what the view shows. Each read fails alone: a slow one leaves its part out, not the page. Database reads only. */
export async function KeywordsView({ project }: { project: Project }) {
  const guard = <T,>(what: string, read: Promise<T>) =>
    withTimeout(read, LOAD_TIMEOUT_MS).catch((err) => {
      console.error(`[dashboard] couldn't read ${what} for project ${project.id}`, err);
      return null;
    });
  const [data, keywords, billing] = await Promise.all([guard("rankings", rank.load(project)), guard("keywords", loadPanelKeywords(project)), loadBillingWorkspace(project.workspaceId)]);
  const waiting = data || !rank.waiting ? null : await guard("what rankings is waiting for", rank.waiting(project));
  return <KeywordsBoard rank={data} waiting={waiting} included={rules.planIncludes(billing, "rank")} keywords={keywords} />;
}
