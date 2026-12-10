import type { RunReading } from "@/lib/activity";
import type { ProjectScope } from "@/lib/workspace";
import { crawlTimeLine } from "./brief";
import { activeCrawl, STALE_AFTER_MS, type AuditCrawl } from "./crawl";
import { doneCrawls } from "./queries";

type CrawlRow = Pick<AuditCrawl, "status" | "maxPages" | "pagesCrawled" | "createdAt" | "startedAt" | "finishedAt">;

/** How long each finished crawl took, newest first. */
export const pastCrawls = (done: readonly Pick<AuditCrawl, "createdAt" | "startedAt" | "finishedAt">[]) => done.filter((c) => c.finishedAt).map((c) => c.finishedAt!.getTime() - (c.startedAt ?? c.createdAt).getTime());

/**
 * The crawl under way. A crawl counts pages against its limit, not against the site's size, which
 * nobody knows until it ends, so the count is said as a ceiling. One the poller is about to give up
 * on (`STALE_AFTER_MS` in crawl.ts) isn't shown as running. Pure.
 */
export function readCrawl(active: CrawlRow | null, done: readonly Pick<AuditCrawl, "createdAt" | "startedAt" | "finishedAt">[], now: Date): RunReading[] {
  if (!active) return [];
  const started = active.startedAt ?? active.createdAt;
  const stuck = now.getTime() - started.getTime() > STALE_AFTER_MS;
  const waiting = active.status === "queued" || active.status === "posting";
  return [
    {
      id: "audit",
      label: "Site audit crawl",
      href: "/audit",
      state: stuck ? "stuck" : waiting ? "queued" : "running",
      startedAt: started.toISOString(),
      ...(active.status === "crawling" ? { progress: { done: active.pagesCrawled, total: active.maxPages, unit: "pages", upTo: true } } : {}),
      ...(active.status === "importing" ? { phase: "Crawl finished, reading the results" } : {}),
      past: pastCrawls(done),
      timing: crawlTimeLine(active.maxPages),
    },
  ];
}

export async function auditRuns(scope: ProjectScope, now = new Date()): Promise<RunReading[]> {
  const active = await activeCrawl(scope);
  if (!active) return [];
  return readCrawl(active, await doneCrawls(scope, 5), now);
}
