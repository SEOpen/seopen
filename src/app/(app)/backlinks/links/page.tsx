import { redirect } from "next/navigation";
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
import { getBacklinks, LIST_LIMIT, type LinkStatus } from "@/modules/backlinks/api";
import { freshnessOf, linksFigures, linksSentence } from "@/modules/backlinks/brief";
import { BacklinksHeader, BacklinksInvalid, CostNote, FilterPills, onFreePlan, param, resolveTarget, RunNeeded, statusPart, targetLabel, wantsRun } from "@/modules/backlinks/header";
import { columnsWithData, DOMAIN_STRENGTH_HELP } from "@/modules/backlinks/logic";
import { href } from "@/modules/keywords/market";

export const metadata = { title: "Links" };

const TITLE = "Links";
const LEAD = "Each link pointing to a domain, strongest source first, with the page it comes from and the text it uses.";

export default async function LinksPage({ searchParams }: PageProps<"/backlinks/links">) {
  const sp = await searchParams;
  // "By page linked to" was a view of this list and is now its own tab. The old address still opens it,
  // with its domain and filters. `run` is never carried: an address that spends must come from a press.
  if (param(sp.view) === "page") redirect(href("/backlinks/pages", { q: param(sp.q), status: param(sp.status), follow: param(sp.follow) }));
  const { target, invalid, project, isProjectDomain, workspaceId } = await resolveTarget(sp.q);
  if (invalid) return <BacklinksInvalid invalid={invalid} title={TITLE} description={LEAD} />;
  if (!target) return <NoProject />;
  const s = param(sp.status);
  const status: LinkStatus = s === "new" || s === "lost" ? s : "live";
  const v = param(sp.view);
  const view = v === "domain" ? v : "all";
  const follow = param(sp.follow) === "dofollow" ? "dofollow" : "any";

  return (
    <Suspense
      fallback={
        <>
          <BacklinksHeader title={TITLE} description={LEAD} status={[target]} target={target} loading />
          <PageSkeleton header={false} shape="report" label="Loading links" />
        </>
      }
    >
      <Links target={target} status={status} view={view} follow={follow} workspaceId={workspaceId} projectId={isProjectDomain ? project!.id : null} run={!(await onFreePlan()) && (await wantsRun(sp.run))} />
    </Suspense>
  );
}

async function Links({
  target,
  status,
  view,
  follow,
  workspaceId,
  projectId,
  run,
}: {
  target: string;
  status: LinkStatus;
  view: "all" | "domain";
  follow: "any" | "dofollow";
  workspaceId: number;
  projectId: number | null;
  run: boolean;
}) {
  const who = targetLabel(target, projectId != null);
  let res;
  try {
    res = await getBacklinks(target, { status, onePerDomain: view !== "all", dofollowOnly: follow === "dofollow", workspaceId, projectId, run });
  } catch (e) {
    return (
      <>
        <BacklinksHeader title={TITLE} description={LEAD} status={[who]} target={target} />
        <ApiError error={e} />
      </>
    );
  }
  const params = {
    q: target,
    status: status === "live" ? undefined : status,
    view: view === "all" ? undefined : view,
    follow: follow === "any" ? undefined : follow,
  };
  const toolbar = (
    <div className="flex flex-wrap items-center gap-2">
      <FilterPills
        basePath="/backlinks/links"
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
        basePath="/backlinks/links"
        params={params}
        name="view"
        label="Links per domain"
        options={[
          { value: "all", label: "All links" },
          { value: "domain", label: "One per domain" },
        ]}
      />
      <FilterPills
        basePath="/backlinks/links"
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
          <RunNeeded what="This backlink list" target={target} costUsd={res.estimateUsd} basePath="/backlinks/links" params={params} ttl="7 days" />
        </div>
      </>
    );
  }
  const timeZone = await currentTimeZone();
  const header = <BacklinksHeader title={TITLE} description={LEAD} status={[who, statusPart(freshnessOf([res.meta], timeZone)), "Kept 7 days"]} target={target} />;
  const rows = res.data.items.map((l) => ({
    source: l.url_from,
    title: l.page_from_title,
    sourceRank: l.domain_from_rank,
    pageRank: l.rank,
    anchor: l.item_type === "image" ? "[image]" : l.anchor,
    target: l.url_to,
    rel: [l.dofollow ? "dofollow" : "nofollow", ...(l.attributes ?? []).filter((a) => a !== "nofollow")].join(" "),
    type: l.item_type,
    spamScore: l.backlink_spam_score,
    firstSeen: l.first_seen,
    lastSeen: l.last_seen,
    flag: l.is_broken ? "broken" : l.is_new ? "new" : l.is_lost ? "lost" : null,
  }));
  return (
    <>
      {header}
      {rows.length === 0 ? (
        <>
          <div className="mb-3">{toolbar}</div>
          <EmptyState title="No links match" description={`The link index has no ${status === "live" ? "" : `${status} `}links to ${target}${follow === "dofollow" ? " that are followed" : ""}. Try another filter above.`} />
        </>
      ) : (
        <>
          <Briefing sentence={linksSentence(status, res.data.total, res.data.items)}>
            {linksFigures(status, res.data.total, res.data.items).map((f) => (
              <FigureView key={f.id} data={f} />
            ))}
          </Briefing>
          <div className="mt-6">
            <DataTable
              filename={`backlinks-${target}`}
              rows={rows}
              initialSort={{ key: "sourceRank", desc: true }}
              toolbar={toolbar}
              columns={columnsWithData(
                [
                  { key: "source", label: "Source page", format: "url" },
                  { key: "sourceRank", label: "Domain strength", format: "number", help: DOMAIN_STRENGTH_HELP },
                  // A different score from Domain strength: this one is the link's own, so it keeps its own name.
                  { key: "pageRank", label: "Link strength", format: "number", help: "The link index's score for this one link, out of 1,000. Domain strength is the score of the whole site it comes from." },
                  { key: "anchor", label: "Link text" },
                  { key: "target", label: "Links to", format: "url" },
                  { key: "rel", label: "Link attributes" },
                  { key: "spamScore", label: "Spam score", format: "number" },
                  { key: "flag", label: "Status", format: "badge", sortable: false },
                  { key: "firstSeen", label: "First seen", format: "date" },
                  { key: "lastSeen", label: "Last seen", format: "date" },
                ],
                rows,
              )}
            />
          </div>
          <p className="mt-2 text-xs text-muted">
            Showing {formatNumber(rows.length)} of {formatNumber(res.data.total)} (top {LIST_LIMIT} by link strength).
          </p>
        </>
      )}
      <CostNote metas={[res.meta]} ttl="7 days" />
    </>
  );
}
