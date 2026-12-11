import { Suspense, type ReactNode } from "react";
import { ApiError } from "@/components/api-error";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { Input } from "@/components/ui/input";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { PlanFeature } from "@/components/ui/plan-feature";
import { formatNumber } from "@/lib/format";
import { listCompetitors, normalizeDomain } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { GAP_LIMIT, getCompetitorGap, isPending, pendingUsd } from "@/modules/backlinks/api";
import { freshnessOf, gapFigures, gapHiddenNote, gapSentence } from "@/modules/backlinks/brief";
import { BacklinksHeader, BacklinksInvalid, CostNote, onFreePlan, param, resolveTarget, RunNeeded, spendRefusal, statusPart, targetLabel, wantsRun } from "@/modules/backlinks/header";
import { columnsWithData, DOMAIN_STRENGTH_HELP, ELEVATED_SPAM, estimateCostUsd, mergeGap, prepareGap } from "@/modules/backlinks/logic";
import { CompetitorSource } from "@/modules/domains/components/competitor-source";
import { isHostname } from "@/modules/domains/transform";
import { LookupButton } from "@/modules/keywords/components/lookup-button";
import { maxCostLabel } from "@/modules/keywords/format";
import type { LookupQuote } from "@/modules/keywords/lookup-quote";

export const metadata = { title: "Link gap" };

const MAX_COMPETITORS = 5;

/** The Note on a row `isBroadLinker` marks: why it sits after the rest. */
const BROAD_NOTE = "Links to every competitor";

const TITLE = "Link gap";
const LEAD = "Domains that link to your competitors but not to this domain: the sites worth asking for a link.";

export default async function GapPage({ searchParams }: PageProps<"/backlinks/gap">) {
  const sp = await searchParams;
  const { target, invalid, project, isProjectDomain, workspaceId } = await resolveTarget(sp.q);
  if (invalid) return <BacklinksInvalid invalid={invalid} title={TITLE} description={LEAD} />;
  if (!target) return <NoProject />;
  const vsParam = param(sp.vs);
  // With nothing typed, the project's own list stands in. It comes back in alphabetical order, and a comparison takes five.
  const fromList = !vsParam && isProjectDomain;
  const listed = vsParam ? vsParam.split(/[\s,]+/).map(normalizeDomain) : isProjectDomain ? await listCompetitors(projectScope(project!)) : [];
  // The form spends as it submits, so a typed word or a repeat never reaches a lookup.
  const competitors = [...new Set(listed)].filter((d) => isHostname(d) && d !== target).slice(0, MAX_COMPETITORS);

  if (competitors.length === 0) {
    // Free has no research credits: it's told what Starter adds instead of offered a lookup it would refuse.
    if (await onFreePlan()) {
      return (
        <>
          <BacklinksHeader title={TITLE} description={LEAD} status={[targetLabel(target, isProjectDomain)]} target={target} />
          <PlanFeature module="backlinks" />
        </>
      );
    }
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[targetLabel(target, isProjectDomain)]} target={target} />
        <EmptyState
          title="No competitors to compare"
          description="A comparison lists the domains that link to your competitors and not to you. Add competitors to your project's list, or type some domains below to use them once."
          action={
            project ? (
              <ButtonLink href="/competitors" variant="secondary">
                Add competitors
              </ButtonLink>
            ) : undefined
          }
        />
        <CompareForm target={target} competitors={competitors} costUsd={estimateCostUsd(GAP_LIMIT)} first refused={await spendRefusal()} />
      </>
    );
  }

  return (
    <Suspense
      fallback={
        <>
          <BacklinksHeader title={TITLE} description={LEAD} status={[target]} target={target} loading />
          <PageSkeleton header={false} shape="report" label="Loading the link gap" />
        </>
      }
    >
      <Gap target={target} competitors={competitors} vs={vsParam} source={<CompetitorSource fromList={fromList} listed={listed.length} max={MAX_COMPETITORS} />} workspaceId={workspaceId} projectId={isProjectDomain ? project!.id : null} run={!(await onFreePlan()) && (await wantsRun(sp.run))} />
    </Suspense>
  );
}

/**
 * A lookup you've just typed: the cost is on the button and it doesn't ask twice, so submitting runs the
 * comparison. Primary only when the page has nothing else to offer. `costUsd` is for the competitors as
 * loaded, and the button follows the field from there. Clearing the field goes back to the project's own
 * competitors when `projectList` is set, so that's priced at the most it can be.
 */
function CompareForm({
  target,
  competitors,
  costUsd,
  projectList = false,
  first = false,
  refused,
}: {
  target: string;
  competitors: string[];
  costUsd: number;
  projectList?: boolean;
  first?: boolean;
  refused: string | undefined;
}) {
  const quote: LookupQuote = {
    kind: "linkGap",
    byCount: Array.from({ length: MAX_COMPETITORS + 1 }, (_, n) => maxCostLabel(estimateCostUsd(GAP_LIMIT) * (n || (projectList ? MAX_COMPETITORS : 1)))),
  };
  return (
    <Card className="mt-8">
      <CardHeader title="Competitors to compare" description={`Up to ${MAX_COMPETITORS}. Each one is looked up once and kept for 7 days.`} />
      <CardBody>
        {/* Keyed on what it loaded: a link to another comparison keeps this page mounted, and the field and price must start over. */}
        <form key={`${target}|${competitors.join()}`} method="get" className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="q" value={target} />
          <input type="hidden" name="run" value="1" />
          <Input name="vs" defaultValue={competitors.join(", ")} placeholder="competitor1.com, competitor2.com" className="max-w-xl flex-[1_1_16rem]" aria-label="Competitor domains" />
          <LookupButton label={maxCostLabel(costUsd)} quote={quote} quiet={!first} refused={refused}>
            Compare
          </LookupButton>
        </form>
      </CardBody>
    </Card>
  );
}

async function Gap({ target, competitors, vs, source, workspaceId, projectId, run }: { target: string; competitors: string[]; vs: string | undefined; source?: ReactNode; workspaceId: number; projectId: number | null; run: boolean }) {
  const who = targetLabel(target, projectId != null);
  const [refused, free] = await Promise.all([spendRefusal(), onFreePlan()]);
  // The form spends as it submits, so Free doesn't get it.
  const compareForm = (costUsd: number) => (free ? null : <CompareForm target={target} competitors={competitors} costUsd={costUsd} projectList={projectId != null} refused={refused} />);
  let fetched;
  try {
    fetched = await Promise.all(competitors.map((c) => getCompetitorGap(c, target, { workspaceId, projectId, run })));
  } catch (e) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[who]} target={target} />
        {source}
        <ApiError error={e} />
        {compareForm(estimateCostUsd(GAP_LIMIT) * competitors.length)}
      </>
    );
  }
  const missing = competitors.filter((_, i) => isPending(fetched[i]));
  if (missing.length) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[who, "Not loaded yet", "Kept 7 days once loaded"]} target={target} />
        {source}
        <RunNeeded what={`The link gap against ${missing.join(", ")}`} target={target} costUsd={pendingUsd(fetched)} basePath="/backlinks/gap" params={{ q: target, vs }} ttl="7 days" />
        {compareForm(pendingUsd(fetched))}
      </>
    );
  }
  const results = fetched.flatMap((r, i) => (isPending(r) ? [] : [{ competitor: competitors[i], ...r }]));
  // The link_gap tool's prospects, with spam kept and listed last. What's left out is named under the table.
  const gap = prepareGap(mergeGap(results.map((r) => ({ competitor: r.competitor, items: r.data }))), target, competitors, { includeSpam: true });
  const rows = gap.rows.map((r) => ({ ...r, note: r.broadLinker ? BROAD_NOTE : undefined }));
  const hidden = gapHiddenNote(gap, target);
  const timeZone = await currentTimeZone();

  return (
    <>
      <BacklinksHeader title={TITLE} description={LEAD} status={[who, statusPart(freshnessOf(results.map((r) => r.meta), timeZone)), "Kept 7 days"]} target={target} />
      {source}
      <Briefing sentence={gapSentence(rows, competitors, target)}>
        {gapFigures(rows, competitors, GAP_LIMIT).map((f) => (
          <FigureView key={f.id} data={f} />
        ))}
      </Briefing>
      {rows.length === 0 ? (
        <div className="mt-6">
          <EmptyState title="No prospects found" description={`Every domain among the top ${GAP_LIMIT} that link to each competitor either links to ${target} too or is left out below. Try other competitors in the form under this.`} />
        </div>
      ) : (
        <>
          <div className="mt-6">
            <DataTable
              filename={`link-gap-${target}`}
              // No initial sort: the rows come in prepareGap's order, which sorting by Links to would undo.
              rows={rows as unknown as Record<string, unknown>[]}
              columns={columnsWithData(
                [
                  { key: "domain", label: "Domain", format: "link", href: "/backlinks?q={domain}" },
                  { key: "note", label: "Note", format: "badge", sortable: false },
                  { key: "competitorCount", label: "Links to", format: "number" },
                  { key: "competitors", label: "Competitors" },
                  { key: "rank", label: "Domain strength", format: "number", help: DOMAIN_STRENGTH_HELP },
                  { key: "backlinks", label: "Backlinks to them", format: "number" },
                  { key: "spamScore", label: "Spam score", format: "number" },
                  { key: "firstSeen", label: "First seen", format: "date" },
                ],
                rows as unknown as Record<string, unknown>[],
              )}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            {formatNumber(rows.length)} prospects from the top {GAP_LIMIT} referring domains of each competitor. Domains linking to more competitors are listed first,
            {rows.some((r) => r.broadLinker) ? " sites that link to every competitor after them," : ""} and those with a spam score of {ELEVATED_SPAM} or more last.
          </p>
        </>
      )}
      {hidden && <p className="mt-1 text-xs text-muted">{hidden}</p>}
      <CostNote metas={results.map((r) => r.meta)} ttl="7 days" />
      {compareForm(0)}
    </>
  );
}
