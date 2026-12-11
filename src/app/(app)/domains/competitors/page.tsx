import Link from "next/link";
import { Suspense } from "react";
import { ApiError } from "@/components/api-error";
import { PageHeader } from "@/components/ui/page-header";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { PlanFeature } from "@/components/ui/plan-feature";
import { Section } from "@/components/ui/section";
import { ModuleTabs } from "@/components/ui/tabs";
import { locationName } from "@/lib/dataforseo/locations";
import { formatNumber } from "@/lib/format";
import { listCompetitors } from "@/lib/projects";
import { competitorsFigures, competitorsSentence } from "@/modules/domains/brief";
import { DomainBriefing, DomainStatus } from "@/modules/domains/components/brief-view";
import { CompetitorsTable } from "@/modules/domains/components/competitors-table";
import { DomainEmpty } from "@/modules/domains/components/domain-empty";
import { DomainStart } from "@/modules/domains/components/domain-start";
import { domainContext, domainTabs, holdToQuote, lookupOf, type DomainContext } from "@/modules/domains/context";
import { COMPETITORS_LIMIT, competitorsSpec, priceQuote, rankOverviewSpec } from "@/modules/domains/requests";
import { competitorRows } from "@/modules/domains/transform";
import type { CompetitorsResult, RankOverviewResult } from "@/modules/domains/types";
import { ResearchForm, RunPrompt } from "@/modules/keywords/components/research-ui";
import { loadOnce, peek, settle } from "@/modules/keywords/dfs";
import { href } from "@/modules/keywords/market";

export const metadata = { title: "Similar sites" };

// What the lookup puts on this page, for the start of it.
const SHOWS = [
  `Up to ${COMPETITORS_LIMIT} sites that rank for the same keywords as the domain, most keywords in common first. Very large sites are left out.`,
  "How many keywords each has in common with it, its average position, and its own keywords and traffic.",
  "A button to add a site to your project's competitors, and a link to compare keywords with it.",
];

const loadCompetitors = (c: DomainContext) => loadOnce<CompetitorsResult>(competitorsSpec(c.q, c.m), { run: c.run, workspaceId: c.workspaceId, projectId: c.project?.id });

export default async function CompetitorsPage({ searchParams }: PageProps<"/domains/competitors">) {
  const sp = await searchParams;
  let c = await domainContext(sp);
  const spec = competitorsSpec(c.q || "x", c.m);
  const cost = c.q && (await peek(spec, c.workspaceId)) ? 0 : spec.estUsd;
  c = holdToQuote(c, sp, cost);
  const left = c.run ? 0 : cost;
  const location = locationName(c.m.locationCode);
  const form = <ResearchForm action="/domains/competitors" q={c.q || c.invalid || ""} placeholder="Domain, e.g. example.com" locationCode={c.m.locationCode} costUsd={left} freshUsd={spec.estUsd} ceiling hidden={{ quoted: priceQuote(lookupOf(c), left) }} refused={c.refused} />;

  return (
    <>
      <PageHeader title="Similar sites" description="Sites that rank on Google for the same keywords as a domain: the way to find competitors you did not know you had." actions={c.q && !c.free ? form : undefined} />
      <ModuleTabs tabs={domainTabs(c.q, c.m.locationCode)} />
      <DomainStatus items={[c.q, location, "Kept 7 days"]} loads={c.q ? () => [loadCompetitors(c)] : undefined} />
      {/* Free has no research credits: it's told what Starter adds instead of offered a lookup it would refuse. */}
      {c.free && (!c.q || cost > 0) ? (
        <PlanFeature module="domains" />
      ) : !c.q ? (
        <>
          <DomainEmpty invalid={c.invalid} title="Pick a domain" description="Enter a domain to find the sites that rank for the same keywords. The price is on the button, and nothing is spent until you press it." action={form} />
          <DomainStart c={c} path="/domains/competitors" shows={SHOWS} />
        </>
      ) : cost > 0 && !c.run ? (
        <>
          <RunPrompt
            title={`Look up the sites similar to ${c.q}`}
            description={`Top ${COMPETITORS_LIMIT} by common keywords, very large sites left out. You pay per row returned.`}
            href={href("/domains/competitors", { q: c.q, loc: c.m.locationCode, run: 1 })}
            costUsd={cost} ceiling refused={c.refused}
          />
          <DomainStart c={c} path="/domains/competitors" shows={SHOWS} />
        </>
      ) : (
        <Suspense fallback={<PageSkeleton header={false} />}>
          <Competitors c={c} />
        </Suspense>
      )}
    </>
  );
}

async function Competitors({ c }: { c: DomainContext }) {
  const loaded = await settle(() => Promise.all([
      loadCompetitors(c),
      peek<RankOverviewResult>(rankOverviewSpec(c.q, c.m), c.workspaceId),
      c.scope ? listCompetitors(c.scope) : Promise.resolve([]),
    ]));
  if (!loaded.ok) return <ApiError error={loaded.error} />;
  const [data, overview, projectCompetitors] = loaded.value;
  if (data.state === "idle") return null;
  const own = overview?.res.tasks[0]?.result?.[0]?.items?.[0]?.metrics.organic?.count ?? null;
  const rows = competitorRows(data.results[0]?.items, c.q, own);
  const total = data.results[0]?.total_count ?? 0;
  return (
    <>
      <DomainBriefing sentence={competitorsSentence(c.q, rows)} figures={competitorsFigures(rows, total, href("/domains", { q: c.q, loc: c.m.locationCode }))} />
      <Section title="Similar sites" description={`${formatNumber(rows.length)} of ${formatNumber(total)} sites. Overlap is the share of ${c.q}'s keywords the other site also ranks for.`}>
        {/* Finding a site here and keeping it are two steps: the list it is kept on, and what was written about it, live under Competitors. */}
        <p className="mb-3 text-sm text-secondary">
          {c.isProject ? "Add to project puts a site on your competitor list. " : "A site is added to your competitor list from your own domain's results. "}
          <Link href="/competitors" className="text-accent underline-offset-3 hover:underline">
            Your competitors
          </Link>{" "}
          holds that list, and{" "}
          <Link href="/competitors/teardowns" className="text-accent underline-offset-3 hover:underline">
            Teardowns
          </Link>{" "}
          holds what an agent wrote about each one.
        </p>
        <CompetitorsTable
          rows={rows}
          target={c.q}
          loc={c.m.locationCode}
          project={c.project ? { id: c.project.id, domain: c.project.domain, competitors: projectCompetitors } : null}
        />
      </Section>
    </>
  );
}
