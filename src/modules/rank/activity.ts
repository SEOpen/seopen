import type { RunReading } from "@/lib/activity";
import type { ProjectScope } from "@/lib/workspace";
import { isInFlight, listRuns, type RankRun } from "./queries";

/** What the Rankings page says about timing while a check runs. */
const TIMING = "This usually takes a few minutes, and results appear as they arrive.";

/** How long each finished check took, newest first. */
export const pastChecks = (runs: readonly Pick<RankRun, "status" | "createdAt" | "finishedAt">[]) => runs.filter((r) => r.status === "done" && r.finishedAt).map((r) => r.finishedAt!.getTime() - r.createdAt.getTime());

/**
 * The rank check under way, read by the page's own rule (`isInFlight`): a run still posting past the
 * hour lost its job, and the next check closes it, so it isn't shown as running. Pure.
 */
export function readRankRuns(runs: readonly RankRun[]): RunReading[] {
  const active = runs.find(isInFlight);
  if (!active) return [];
  const posting = active.status === "posting";
  return [
    {
      id: "rank",
      label: active.kind === "manual" ? "Rank check" : "Scheduled rank check",
      href: "/rank",
      state: posting ? "queued" : "running",
      startedAt: active.createdAt.toISOString(),
      ...(posting ? {} : { progress: { done: active.tasksDone, total: active.tasksTotal, unit: "keywords" } }),
      past: pastChecks(runs),
      timing: TIMING,
    },
  ];
}

export async function rankRuns(scope: ProjectScope): Promise<RunReading[]> {
  return readRankRuns(await listRuns(scope, 12));
}
