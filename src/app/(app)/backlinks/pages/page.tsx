import { Suspense } from "react";
import { ApiError } from "@/components/api-error";
import { NoProject } from "@/components/require-project";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { formatNumber } from "@/lib/format";
import { currentTimeZone } from "@/lib/workspace/current";
import { getBacklinks, type LinkStatus } from "@/modules/backlinks/api";
import { freshnessOf } from "@/modules/backlinks/brief";
import { BacklinksHeader, BacklinksInvalid, CostNote, FilterPills, onFreePlan, param, resolveTarget, RunNeeded, statusPart, targetLabel, wantsRun } from "@/modules/backlinks/header";
import { columnsWithData, linkedPageRows } from "@/modules/backlinks/logic";

export const metadata = { title: "Most-linked pages" };

const TITLE = "Most-linked pages";
const LEAD = "The pages of a domain that the most other sites link to: what earns it its links.";
const PATH = "/backlinks/pages";

/** Until this was a tab it was the Links tab's "By page linked to" view (`/backlinks/links?view=page`), which now redirects here. */
export default async function LinkedPagesPage({ searchParams }: PageProps<"/backlinks/pages">) {
  const sp = await searchParams;
  const { target, invalid, project, isProjectDomain, workspaceId } = await resolveTarget(sp.q);
  if (invalid) return <BacklinksInvalid invalid={invalid} title={TITLE} description={LEAD} />;
  if (!target) return <NoProject />;
  const s = param(sp.status);
  const status: LinkStatus = s === "new" || s === "lost" ? s : "live";
  const follow = param(sp.follow) === "dofollow" ? "dofollow" : "any";

  return (
    <Suspense
      fallback={
        <>
          <BacklinksHeader title={TITLE} description={LEAD} status={[target]} target={target} loading />
          <PageSkeleton header={false} shape="table" label="Loading the most-linked pages" />
        </>
      }
    >
      {/* Free never asks to spend, so a run=1 address only reads what's already saved. */}
      <Pages target={target} status={status} follow={follow} workspaceId={workspaceId} projectId={isProjectDomain ? project!.id : null} run={!(await onFreePlan()) && (await wantsRun(sp.run))} />
    </Suspense>
  );
}

async function Pages({ target, status, follow, workspaceId, projectId, run }: { target: string; status: LinkStatus; follow: "any" | "dofollow"; workspaceId: number; projectId: number | null; run: boolean }) {
  const who = targetLabel(target, projectId != null);
  let res;
  try {
    // The same request as the Links tab's "One per domain", so one saved list serves both tabs.
    res = await getBacklinks(target, { status, onePerDomain: true, dofollowOnly: follow === "dofollow", workspaceId, projectId, run });
  } catch (e) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[who]} target={target} />
        <ApiError error={e} />
      </>
    );
  }
  const params = { q: target, status: status === "live" ? undefined : status, follow: follow === "any" ? undefined : follow };
  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <FilterPills
        basePath={PATH}
        params={params}
        name="status"
        label="Link status"
        options={[
          { value: "live", label: "Live" },
          { value: "new", label: "New" },
          { value: "lost", label: "Lost" },
        ]}
      />
      <FilterPills
        basePath={PATH}
        params={params}
        name="follow"
        label="Followed links"
        options={[
          { value: "any", label: "Any" },
          { value: "dofollow", label: "Followed only" },
        ]}
      />
    </div>
  );
  if ("pending" in res) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[who, "Not loaded yet", "Kept 7 days once loaded"]} target={target} />
        <div className="flex flex-col gap-3">
          {toolbar}
          <RunNeeded what="The most-linked pages" target={target} costUsd={res.estimateUsd} basePath={PATH} params={params} ttl="7 days" />
        </div>
      </>
    );
  }
  const timeZone = await currentTimeZone();
  const pages = linkedPageRows(res.data.items).map((p) => ({
    url: p.url,
    referringDomains: p.referringDomains,
    dofollow: p.dofollow,
    topDomains: p.topDomains.map((d) => d.domain).join(", "),
    anchors: p.anchors.join(" · "),
  }));
  return (
    <>
      <BacklinksHeader title={TITLE} description={LEAD} status={[who, statusPart(freshnessOf([res.meta], timeZone)), "Kept 7 days"]} target={target} />
      {pages.length === 0 ? (
        <>
          <div className="mb-3">{toolbar}</div>
          <EmptyState title="No linked pages match" description={`The link index has no ${status === "live" ? "" : `${status} `}links to ${target}${follow === "dofollow" ? " that are followed" : ""}, so no page of it is linked to. Try another filter above.`} />
        </>
      ) : (
        <>
          <DataTable
            filename={`linked-pages-${target}`}
            rows={pages}
            initialSort={{ key: "referringDomains", desc: true }}
            toolbar={toolbar}
            columns={columnsWithData(
              [
                { key: "url", label: "Page linked to", format: "url" },
                { key: "referringDomains", label: "Linking domains", format: "number", help: "How many of the linking domains read here link to this page, counting one link from each." },
                { key: "dofollow", label: "Followed", format: "number", help: "How many of those domains link without a nofollow mark." },
                { key: "topDomains", label: "Strongest linking domains", sortable: false },
                { key: "anchors", label: "Link text", sortable: false },
              ],
              pages,
            )}
          />
          <p className="mt-2 text-xs text-muted">
            {formatNumber(pages.length)} pages, from the {formatNumber(res.data.items.length)} strongest of {formatNumber(res.data.total)} linking domains, one link from each.
          </p>
        </>
      )}
      <CostNote metas={[res.meta]} ttl="7 days" />
    </>
  );
}
