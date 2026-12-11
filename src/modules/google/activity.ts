import type { RunReading } from "@/lib/activity";
import type { Project } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { getPlausibleSyncState } from "@/modules/plausible/sync";
import { getPosthogSyncState } from "@/modules/posthog/sync";
import { getUmamiSyncState } from "@/modules/umami/sync";
import { analyticsSourceOf, SOURCE_LABEL } from "./ai-referrals";
import { getSyncState } from "./sync";

type SyncRow = NonNullable<Awaited<ReturnType<typeof getSyncState>>>;

/** What the Search Console page says while the first sync is on its way. */
const TIMING = "The first sync pulls the last few days, then backfills history in the background.";

/**
 * A sync that is queued or running, from its state row. A sync keeps no count of work done, only how
 * far back its history has loaded, so it says a phase and no progress. Pure.
 */
export function readSync(id: string, label: string, href: string, state: Pick<SyncRow, "status" | "lastRunAt" | "backfillDone"> | null): RunReading[] {
  if (!state || (state.status !== "queued" && state.status !== "running")) return [];
  const running = state.status === "running";
  return [
    {
      id,
      label,
      href,
      state: running ? "running" : "queued",
      // A queued sync's `lastRunAt` is the run before it, which isn't when this one was asked for.
      startedAt: running && state.lastRunAt ? state.lastRunAt.toISOString() : null,
      ...(running ? { phase: state.backfillDone ? "Pulling the last few days" : "Loading history, oldest first" } : {}),
      slow: true,
      past: [],
      timing: TIMING,
    },
  ];
}

/** The project's Search Console sync and its Analytics source's sync, when either is under way. */
export async function syncRuns(project: Project): Promise<RunReading[]> {
  const scope = projectScope(project);
  const source = analyticsSourceOf(project);
  const [gsc, analytics] = await Promise.all([
    project.gscProperty ? getSyncState(scope, "gsc") : null,
    source?.key === "ga4" ? getSyncState(scope, "ga4") : source?.key === "posthog" ? getPosthogSyncState(scope) : source?.key === "plausible" ? getPlausibleSyncState(scope) : source?.key === "umami" ? getUmamiSyncState(scope) : null,
  ]);
  return [...readSync("sync:gsc", "Search Console sync", "/gsc", gsc), ...readSync("sync:analytics", source ? `${SOURCE_LABEL[source.key]} sync` : "Analytics sync", "/analytics", analytics)];
}
