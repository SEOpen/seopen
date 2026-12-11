import { Suspense } from "react";
import { ApiError } from "@/components/api-error";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { formatNumber } from "@/lib/format";
import { currentTimeZone } from "@/lib/workspace/current";
import { getReferringDomains, LIST_LIMIT, type DomainStatus } from "@/modules/backlinks/api";
import { domainsFigures, domainsSentence, freshnessOf, type DomainFacts } from "@/modules/backlinks/brief";
import { BacklinksHeader, BacklinksInvalid, CostNote, FilterPills, onFreePlan, param, resolveTarget, RunNeeded, statusPart, targetLabel, wantsRun } from "@/modules/backlinks/header";
import { columnsWithData, DOMAIN_STRENGTH_HELP, isWithinDays, stripWww } from "@/modules/backlinks/logic";

export const metadata = { title: "Referring domains" };

const TITLE = "Referring domains";
const LEAD = "The domains that link to a domain, strongest first, with when each was first seen and how spammy its links look.";

export default async function ReferringDomainsPage({ searchParams }: PageProps<"/backlinks/referring-domains">) {
  const sp = await searchParams;
  const { target, invalid, project, isProjectDomain, workspaceId } = await resolveTarget(sp.q);
  if (invalid) return <BacklinksInvalid invalid={invalid} title={TITLE} description={LEAD} />;
  if (!target) return <NoProject />;
  const status: DomainStatus = param(sp.status) === "lost" ? "lost" : "live";

  return (
    <Suspense
      fallback={
        <>
          <BacklinksHeader title={TITLE} description={LEAD} status={[target]} target={target} loading />
          <PageSkeleton header={false} shape="report" label="Loading referring domains" />
        </>
      }
    >
      <Domains target={target} status={status} workspaceId={workspaceId} projectId={isProjectDomain ? project!.id : null} run={!(await onFreePlan()) && (await wantsRun(sp.run))} />
    </Suspense>
  );
}

async function Domains({ target, status, workspaceId, projectId, run }: { target: string; status: DomainStatus; workspaceId: number; projectId: number | null; run: boolean }) {
  let res;
  try {
    res = await getReferringDomains(target, { status, workspaceId, projectId, run });
  } catch (e) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[targetLabel(target, projectId != null)]} target={target} />
        <ApiError error={e} />
      </>
    );
  }
  const filterParams = { q: target, status: status === "live" ? undefined : status };
  const pills = (
    <FilterPills
      basePath="/backlinks/referring-domains"
      params={filterParams}
      name="status"
      label="Domain status"
      options={[
        { value: "live", label: "Live" },
        { value: "lost", label: "Lost" },
      ]}
    />
  );
  if ("pending" in res) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[targetLabel(target, projectId != null), "Not loaded yet", "Kept 7 days once loaded"]} target={target} />
        <div className="flex flex-col gap-3">
          <div>{pills}</div>
          <RunNeeded what={`${status === "lost" ? "Lost" : "Live"} referring domains`} target={target} costUsd={res.estimateUsd} basePath="/backlinks/referring-domains" params={filterParams} ttl="7 days" />
        </div>
      </>
    );
  }
  const rows = res.data.items.map((d) => {
    const countries = Object.entries(d.referring_links_countries ?? {}).filter(([c]) => c && c !== "WW");
    return {
      domain: stripWww(d.domain),
      rank: d.rank,
      backlinks: d.backlinks,
      dofollow: (d.referring_domains_nofollow ?? 0) > 0 ? "nofollow" : "dofollow",
      spamScore: d.backlinks_spam_score,
      tld: d.domain.split(".").pop(),
      country: countries.sort((a, b) => b[1] - a[1])[0]?.[0] ?? null,
      firstSeen: d.first_seen,
      lostDate: d.lost_date,
      isNew: isWithinDays(d.first_seen, 30) ? "new" : null,
    };
  });
  const facts: DomainFacts[] = rows.map((r) => ({ firstSeen: r.firstSeen, lostDate: r.lostDate, nofollow: r.dofollow === "nofollow", spamScore: r.spamScore }));
  const timeZone = await currentTimeZone();

  return (
    <>
      <BacklinksHeader title={TITLE} description={LEAD} status={[targetLabel(target, projectId != null), statusPart(freshnessOf([res.meta], timeZone)), "Kept 7 days"]} target={target} />
      {rows.length === 0 ? (
        <>
          <div className="mb-3">{pills}</div>
          <EmptyState
            title={status === "lost" ? "No lost referring domains" : "No referring domains"}
            description={status === "lost" ? `The link index has no domains on record that stopped linking to ${target}.` : `The link index has no domains linking to ${target}. Check the spelling, or look up another domain in the box above.`}
          />
        </>
      ) : (
        <>
          <Briefing sentence={domainsSentence(status, res.data.total, facts)}>
            {domainsFigures(status, res.data.total, facts, `/backlinks/review?q=${encodeURIComponent(target)}`).map((f) => (
              <FigureView key={f.id} data={f} />
            ))}
          </Briefing>
          <div className="mt-6">
            <DataTable
              filename={`referring-domains-${target}`}
              rows={rows}
              initialSort={{ key: "rank", desc: true }}
              toolbar={pills}
              columns={columnsWithData(
                [
                  { key: "domain", label: "Domain", format: "link", href: "/backlinks?q={domain}" },
                  { key: "isNew", label: "Status", format: "badge", sortable: false },
                  { key: "rank", label: "Domain strength", format: "number", help: DOMAIN_STRENGTH_HELP },
                  { key: "backlinks", label: "Backlinks", format: "number" },
                  { key: "dofollow", label: "Follow", format: "badge" },
                  { key: "spamScore", label: "Spam score", format: "number", help: "The link index's spam score for this domain's links, from 0 to 100. Higher looks more like spam." },
                  { key: "tld", label: "Domain ending" },
                  { key: "country", label: "Country" },
                  { key: "firstSeen", label: "First seen", format: "date" },
                  ...(status === "lost" ? [{ key: "lostDate", label: "Lost", format: "date" as const }] : []),
                ],
                rows,
              )}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            Showing {formatNumber(rows.length)} of {formatNumber(res.data.total)} {status} domains (top {LIST_LIMIT} by domain strength). &ldquo;new&rdquo; means first seen in the last 30 days.
          </p>
        </>
      )}
      <CostNote metas={[res.meta]} ttl="7 days" />
    </>
  );
}
