import type { RunReading } from "@/lib/activity";
import { isStalePosting } from "@/lib/check-failure";
import type { ProjectScope } from "@/lib/workspace";
import { listBusinesses, listChecks } from "./queries";
import type { LocalBusiness, LocalCheck } from "./tracker";

/** What a business's page says about timing while a check runs. */
const TIMING = "Google Maps results usually land within a few minutes.";

type CheckRow = Pick<LocalCheck, "businessId" | "status" | "tasksTotal" | "tasksDone" | "tasksFailed" | "createdAt" | "finishedAt">;

/**
 * Each business's check under way, by Local's own rule: posting or pending, and not stuck posting
 * past the hour, which the next check closes (`isStalePosting`). `checks` is newest first. Pure.
 */
export function readLocalChecks(businesses: readonly Pick<LocalBusiness, "id" | "title">[], checks: readonly CheckRow[], now: Date): RunReading[] {
  const past = checks.filter((c) => c.status === "done" && c.finishedAt).map((c) => c.finishedAt!.getTime() - c.createdAt.getTime());
  return businesses.flatMap((b): RunReading[] => {
    const active = checks.find((c) => c.businessId === b.id && (c.status === "posting" || c.status === "pending") && !isStalePosting(c, now));
    if (!active) return [];
    const posting = active.status === "posting";
    return [
      {
        id: `local:${b.id}`,
        label: `Local SEO check: ${b.title}`,
        href: `/local/${b.id}`,
        state: posting ? "queued" : "running",
        startedAt: active.createdAt.toISOString(),
        ...(posting ? {} : { progress: { done: active.tasksDone + active.tasksFailed, total: active.tasksTotal, unit: "points" } }),
        past,
        timing: TIMING,
      },
    ];
  });
}

export async function localRuns(scope: ProjectScope, now = new Date()): Promise<RunReading[]> {
  const businesses = await listBusinesses(scope);
  if (!businesses.length) return [];
  return readLocalChecks(businesses, await listChecks(scope, businesses.map((b) => b.id), 40), now);
}
