import { NoProject } from "@/components/require-project";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { EmptyState } from "@/components/ui/empty-state";
import { Figure, FigureStrip } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { RunPanel } from "@/components/ui/run-panel";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { isInternal, showsDollarCosts } from "@/lib/billing/gates";
import { spendState } from "@/lib/billing/spend";
import { lighthouseRefusal, loadBillingWorkspace } from "@/lib/billing/workspace";
import { plainLighthouseFailure } from "@/lib/dataforseo/failure-copy";
import { formatDateTimeZoned } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { startLighthouse } from "@/modules/audit/actions";
import { readLighthouse } from "@/modules/audit/activity";
import { AuditTabs } from "@/modules/audit/components/bits";
import { CrawlRun } from "@/modules/audit/components/crawl-run";
import { LighthouseButton } from "@/modules/audit/components/lighthouse-button";
import { latestLighthouse } from "@/modules/audit/queries";
import { rules } from "@/plan-policy/rules";

export const metadata = { title: "Homepage speed" };

/** The bands the scores are read in: 90 and up, 50 to 89, and under 50. */
const GOOD_FROM = 90;
const POOR_UNDER = 50;
const BANDS = `${GOOD_FROM} and up reads as good, ${POOR_UNDER} to ${GOOD_FROM - 1} as needing work, and under ${POOR_UNDER} as poor.`;

/** The homepage's Lighthouse scores and timings from one desktop test, and the button that runs another. */
export default async function SpeedPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);
  const [ws, spend, timeZone, lighthouse] = await Promise.all([currentWorkspace(), spendState(project.workspaceId), currentTimeZone(), latestLighthouse(scope)]);
  const runs = readLighthouse(lighthouse);
  // The plan's answer first, as the action gives it: a plan without Lighthouse says so here, not after a press.
  const planRefusal = lighthouseRefusal(await loadBillingWorkspace(project.workspaceId));
  const run = (
    <ActionForm action={startLighthouse} align="end">
      <LighthouseButton queued={lighthouse?.status === "queued"} showCost={showsDollarCosts(ws)} refused={planRefusal?.message ?? spend.refusal?.message} />
    </ActionForm>
  );

  return (
    <>
      <PageHeader title="Homepage speed" description={`How fast the homepage of ${project.domain} loads and how it scores in Lighthouse, Google's page test.`} actions={lighthouse && run} />
      <AuditTabs />
      {lighthouse && <StatusLine items={["Lighthouse, desktop", `https://${project.domain}/`, lighthouse.status === "queued" ? null : `Tested ${formatDateTimeZoned(lighthouse.createdAt, timeZone)}`]} />}
      {/* A test takes a couple of minutes, so the page looks again sooner than it does for a crawl. */}
      <RunPanel runs={runs} now={new Date()} seconds={8} />
      <CrawlRun scope={scope} />

      {!lighthouse && planRefusal && (
        <EmptyState
          title="Homepage speed tests aren't on this plan"
          description={planRefusal.message}
          action={rules.plansHref ? <ButtonLink href={rules.plansHref}>See plans</ButtonLink> : undefined}
        />
      )}
      {!lighthouse && !planRefusal && (
        <EmptyState
          title="No Lighthouse test yet"
          description="A test loads the homepage once on a desktop and scores it from 0 to 100 for performance, accessibility, best practices and SEO, with how long the main content took to show. It takes up to 2 minutes."
          action={run}
        />
      )}
      {lighthouse?.status === "failed" && <Callout tone="bad" title="The last test failed">{isInternal(ws) && lighthouse.error ? lighthouse.error : plainLighthouseFailure(lighthouse.error)}</Callout>}
      {lighthouse?.status === "done" && (
        <>
          <FigureStrip label="Lighthouse scores">
            <Score label="Performance" value={lighthouse.performance} help={`Lighthouse's score for how fast the page loads and responds, out of 100. ${BANDS}`} />
            <Score label="Accessibility" value={lighthouse.accessibility} help={`Lighthouse's score for how well the page works with assistive technology, out of 100. ${BANDS}`} />
            <Score label="Best practices" value={lighthouse.bestPractices} help={`Lighthouse's score for the page's code health and security practices, out of 100. ${BANDS}`} />
            <Score label="SEO" value={lighthouse.seo} help={`Lighthouse's score for the basics a search engine needs from a page, out of 100. It is not the audit's health score. ${BANDS}`} />
          </FigureStrip>
          {lighthouse.metrics && (
            <Section title="Timings" description="From the same test. One run on one connection, so a second test can read a little differently.">
              <FigureStrip label="Lighthouse timings">
                <Figure small label="Main content shows" value={fmtMs(lighthouse.metrics.lcp)} help="Largest Contentful Paint: when the biggest piece of content on the screen finished drawing." />
                <Figure small label="First content shows" value={fmtMs(lighthouse.metrics.fcp)} help="First Contentful Paint: when the first text or image appeared." />
                <Figure small label="Page blocked for" value={fmtMs(lighthouse.metrics.tbt)} help="Total Blocking Time: how long scripts kept the page from responding while it loaded." />
                <Figure small label="Layout shift" value={lighthouse.metrics.cls?.toFixed(3) ?? "–"} help="Cumulative Layout Shift: how much the content moved about while the page loaded. Lower is steadier." />
              </FigureStrip>
            </Section>
          )}
        </>
      )}
    </>
  );
}

function fmtMs(v: number | null | undefined) {
  if (v == null) return "–";
  return v >= 1000 ? `${(v / 1000).toFixed(1)} s` : `${Math.round(v)} ms`;
}

function Score({ label, value, help }: { label: string; value: number | null; help: string }) {
  const band = value == null ? null : value >= GOOD_FROM ? (["good", "Good"] as const) : value >= POOR_UNDER ? (["warn", "Needs work"] as const) : (["bad", "Poor"] as const);
  return <Figure label={label} value={value ?? "–"} help={help} caption={band && <Badge tone={band[0]}>{band[1]}</Badge>} />;
}
