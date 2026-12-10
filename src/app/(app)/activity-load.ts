import "server-only";
import { cache } from "react";
import { sortRuns, type RunReading } from "@/lib/activity";
import type { CheckFailure } from "@/lib/check-failure";
import type { Project } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { aiRuns } from "@/modules/ai/activity";
import { auditRuns } from "@/modules/audit/activity";
import { syncRuns } from "@/modules/google/activity";
import { localRuns } from "@/modules/local/activity";
import { rankRuns } from "@/modules/rank/activity";
import { LOAD_TIMEOUT_MS, loadFailures, withTimeout } from "./dashboard-load";
import { DASHBOARD_MODULES } from "./dashboard-modules";

/** A source whose newest check failed or needs reconnecting, with the name its sidebar row has. */
export interface FailedCheck {
  id: string;
  label: string;
  failure: CheckFailure;
}

export interface ProjectActivity {
  /** What is under way, running first. */
  runs: RunReading[];
  /** Whose newest check failed, in the dashboard's order. */
  failed: FailedCheck[];
}

/** Each module's reader of what it has in flight. One that can't be read is logged and says nothing, so it can't take the page. */
const READERS: readonly { id: string; read: (project: Project) => Promise<RunReading[]> }[] = [
  { id: "audit", read: (p) => auditRuns(projectScope(p)) },
  { id: "rank", read: (p) => rankRuns(projectScope(p)) },
  { id: "ai", read: (p) => aiRuns(projectScope(p)) },
  { id: "local", read: (p) => localRuns(projectScope(p)) },
  { id: "sync", read: (p) => syncRuns(p) },
];

/** What is running for a project, from each module's own rows. Cached per request, so the home's sections share one read. */
export const loadRuns = cache(async function loadRuns(project: Project): Promise<RunReading[]> {
  const read = await Promise.all(
    READERS.map(({ id, read }) =>
      withTimeout(read(project), LOAD_TIMEOUT_MS).catch((err) => {
        console.error(`[activity] ${id} couldn't read what is running for project ${project.id}`, err);
        return [] as RunReading[];
      }),
    ),
  );
  return sortRuns(read.flat());
});

/** What is running and what failed for a project: the home's first section and the sidebar's indicator. */
export async function loadActivity(project: Project, timeZone: string): Promise<ProjectActivity> {
  const [runs, failures] = await Promise.all([loadRuns(project), loadFailures([project], timeZone)]);
  const mine = failures.get(project.id);
  const failed = DASHBOARD_MODULES.flatMap((m): FailedCheck[] => {
    const failure = mine?.get(m.id);
    return failure ? [{ id: m.id, label: m.label, failure }] : [];
  });
  return { runs, failed };
}
