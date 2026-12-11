import type { RunReading } from "@/lib/activity";
import type { ProjectScope } from "@/lib/workspace";
import { listRuns, type Run } from "./data";
import { GIVE_UP_MS, STALE_QUEUED_MS } from "./run";

/** What the AI visibility page says about timing while a run is in progress. */
const TIMING = "Answers arrive over a few minutes, a few at a time.";

const ACTIVE = new Set(["queued", "running"]);

/**
 * Whether a run still marked in flight is past the point where the poller gives up on it: a queued
 * run a day old lost its job, and no answer arrives after 73 hours (`STALE_QUEUED_MS`, `GIVE_UP_MS`
 * in run.ts). The poller closes those rows; until it does, they aren't shown as running.
 */
export function isGivenUp(run: Pick<Run, "status" | "startedAt">, now: Date): boolean {
  const age = now.getTime() - run.startedAt.getTime();
  return (run.status === "queued" && age > STALE_QUEUED_MS) || age > GIVE_UP_MS;
}

/** The AI visibility run under way, newest first in. Pure. */
export function readAiRuns(runs: readonly Run[], now: Date): RunReading[] {
  const active = runs.find((r) => ACTIVE.has(r.status));
  if (!active) return [];
  const past = runs.filter((r) => r.status === "done" && r.finishedAt).map((r) => r.finishedAt!.getTime() - r.startedAt.getTime());
  const state = isGivenUp(active, now) ? "stuck" : active.status === "queued" ? "queued" : "running";
  return [
    {
      id: "ai",
      label: "AI visibility run",
      href: "/ai",
      state,
      startedAt: active.startedAt.toISOString(),
      ...(active.tasksTotal > 0 ? { progress: { done: active.tasksDone, total: active.tasksTotal, unit: "answers" } } : {}),
      past,
      timing: TIMING,
    },
  ];
}

export async function aiRuns(scope: ProjectScope, now = new Date()): Promise<RunReading[]> {
  return readAiRuns(await listRuns(scope, 12), now);
}
