import { NoProject } from "@/components/require-project";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, type ColumnSpec } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { isInternal, showsDollarCosts } from "@/lib/billing/gates";
import { isStalePosting, POSTING_NEVER_FINISHED } from "@/lib/check-failure";
import { plainRankFailure } from "@/lib/dataforseo/failure-copy";
import { timeZoneLabel } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { runDay, runProgress, withoutEmptyColumns } from "@/modules/rank/brief";
import { CheckNowButtons, RankStatusLine, RankTabs, RunStatus } from "@/modules/rank/components/chrome";
import { listRuns, loadTracker } from "@/modules/rank/queries";

export const metadata = { title: "Rank checks" };

/** How many checks the log keeps on screen, newest first. */
const SHOWN = 30;

export default async function RankChecksPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const [ws, timeZone, state, runs] = await Promise.all([currentWorkspace(), currentTimeZone(), loadTracker(projectScope(project)), listRuns(projectScope(project), SHOWN)]);
  // Customers' checks are covered by the plan, so the cost is SEOpen's own and a customer's page never receives it: not in a column, not in the rows.
  const showCost = showsDollarCosts(ws);
  // The stored error is for the people who run SEOpen; everyone else gets the plain wording.
  const rawErrors = isInternal(ws);
  const tracking = state.keywords.some((k) => k.active);

  const runRows = runs.map((r) => ({
    id: r.id,
    date: runDay(r.createdAt, timeZone),
    place: state.places.find((p) => p.code === r.locationCode)?.name ?? "",
    kind: r.kind === "sweep" ? "weekly" : r.kind,
    depth: r.aiOverview ? `Top ${r.depth} + AI Overviews` : `Top ${r.depth}`,
    // Past the hour nothing is posting any more, whether or not a later check has closed the row: the callout above says the same.
    status: isStalePosting(r) || r.error === POSTING_NEVER_FINISHED ? "didn't start" : r.status,
    progress: runProgress(r),
    ...(showCost ? { cost: r.costUsd } : {}),
    started: r.createdAt,
    finished: r.finishedAt,
    error: rawErrors ? (r.error ?? "") : plainRankFailure(r.error),
  }));
  const runColumns: ColumnSpec[] = [
    { key: "date", label: "Date", format: "date" },
    { key: "place", label: "Searched from" },
    { key: "kind", label: "Kind", format: "badge", help: "Daily and weekly are the scheduled checks, set on the Settings tab. Manual is one started with Check now or Deep check." },
    { key: "depth", label: "Depth", help: "How many of Google's results each keyword's look read." },
    { key: "status", label: "Status", format: "badge" },
    { key: "progress", label: "Results", help: "Keywords looked up, of those tracked. Extra looks are the second and third lookups of a keyword that came back missing or far lower. Not confirmed counts the keywords no look found, which keep their last position." },
    ...(showCost ? [{ key: "cost", label: "Cost", format: "usd" } as const] : []),
    { key: "started", label: "Started", format: "datetime" },
    { key: "finished", label: "Finished", format: "datetime" },
    { key: "error", label: "Error" },
  ];

  return (
    <>
      <PageHeader title="Rank checks" description="Every rank check this project has run: when, how deep it looked, and what came back." actions={<CheckNowButtons project={project} state={state} />} />
      <RankTabs hasResults={state.dates.length > 0} />
      <RankStatusLine state={state} items={[runs.length > 0 && `The last ${SHOWN}, newest first`, `Times are in ${timeZoneLabel(timeZone)}`]} />
      <RunStatus state={state} resultsBelow={false} runs={runs} />

      {runRows.length ? (
        <DataTable filename="rank-runs" searchable={false} pageSize={15} rows={runRows} columns={withoutEmptyColumns(runColumns, runRows, ["place", "error"])} />
      ) : (
        <EmptyState
          title="No checks yet"
          description={tracking ? "Each check is listed here once it starts, with how many keywords it looked up and how long it took." : "Checks start once you track a keyword. Each one is then listed here, with how many keywords it looked up and how long it took."}
          action={tracking ? undefined : <ButtonLink href="/rank">Add keywords</ButtonLink>}
        />
      )}
    </>
  );
}
