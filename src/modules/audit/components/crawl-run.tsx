import { ButtonLink } from "@/components/ui/button";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { RunPanel } from "@/components/ui/run-panel";
import { showsDollarCosts } from "@/lib/billing/gates";
import { formatDateTime, formatNumber, formatUsd } from "@/lib/format";
import type { ProjectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { stopActiveCrawl } from "../actions";
import { readCrawl } from "../activity";
import { activeCrawl, type AuditCrawl } from "../crawl";
import { doneCrawls } from "../queries";

/**
 * The crawl under way, on every Site audit page, as the row the project home and the sidebar show.
 * The panel refreshes the page while the crawl runs. Under it: what only a crawl can say, its queue,
 * the most it can cost (the owner's workspace only) and when it was last asked how far it is.
 * `active` is for a page that has already read the running crawl; without it the panel reads it.
 */
export async function CrawlRun({ scope, active }: { scope: ProjectScope; active?: AuditCrawl | null }) {
  const crawl = active === undefined ? await activeCrawl(scope) : active;
  if (!crawl) return null;
  const [done, ws, timeZone] = await Promise.all([doneCrawls(scope, 5), currentWorkspace(), currentTimeZone()]);
  const now = new Date();
  const facts = [
    crawl.status === "importing" ? null : `${formatNumber(crawl.pagesInQueue)} in queue`,
    showsDollarCosts(ws) ? `Up to ${formatUsd(crawl.estimatedCostUsd)}` : null,
    crawl.lastPolledAt ? `Last checked ${formatDateTime(crawl.lastPolledAt, timeZone)}` : null,
  ].filter(Boolean);
  return (
    <RunPanel runs={readCrawl(crawl, done, now)} now={now}>
      {facts.length > 0 && facts.join(" · ")}
    </RunPanel>
  );
}

/**
 * The header's action on the pages that control a crawl: stop the one under way and keep what it
 * found, or go and start one. A crawl whose results are being read can no longer be stopped, so
 * that state has no action.
 */
export function CrawlAction({ running }: { running: Pick<AuditCrawl, "status"> | null }) {
  if (!running) return <ButtonLink href="/audit/crawls">New crawl</ButtonLink>;
  if (running.status === "importing") return null;
  return (
    <form action={stopActiveCrawl}>
      <ConfirmSubmit size="md" question="Stop this crawl and keep what it found so far?" confirmLabel="Stop crawl">
        Stop and keep results
      </ConfirmSubmit>
    </form>
  );
}
