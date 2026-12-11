import Link from "next/link";
import { CheckFailureCallout } from "@/components/ui/check-failure-callout";
import { PageHeader } from "@/components/ui/page-header";
import { RunPanel } from "@/components/ui/run-panel";
import { StatusLine } from "@/components/ui/status-line";
import { ModuleTabs } from "@/components/ui/tabs";
import { checkGate } from "@/lib/billing/check-gate";
import { showsDollarCosts } from "@/lib/billing/gates";
import { spendState } from "@/lib/billing/spend";
import { checkIsMainAction, failureAgain, failureLink, isStalePosting, lastTry, pageFailure } from "@/lib/check-failure";
import { formatDateTimeZoned, formatShortDate } from "@/lib/format";
import type { Project } from "@/lib/projects";
import { cn } from "@/lib/utils";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { readLocalChecks } from "./activity";
import { businessStatus } from "./brief";
import { CheckNowForm } from "./components/forms";
import { localFailure } from "./failure";
import { checkStats, listChecks, listKeywords, withResults, type LocalKeyword } from "./queries";
import { CHECK_EVERY_DAYS, getBusiness } from "./tracker";

/**
 * One business's pages: Results at /local/<id>, then Keywords, History and Settings under it. Each
 * is its own route, so a tab is an address and the map's `?k=` and `?check=` travel between them
 * (the tab row carries the page's query). The sidebar's table can't hold an id, so the tab list is
 * built here. Every page loads the same reading and draws the same top, so the title, the run in
 * progress and a failed check read the same whichever tab is open.
 */
export const businessTabs = (businessId: number) => [
  { href: `/local/${businessId}`, label: "Results" },
  { href: `/local/${businessId}/keywords`, label: "Keywords" },
  { href: `/local/${businessId}/history`, label: "History" },
  { href: `/local/${businessId}/settings`, label: "Settings" },
];

/** A whole number from the query, or NaN. */
export const queryId = (v: string | string[] | undefined) => (typeof v === "string" ? Number(v) : NaN);

/**
 * The Results page showing one keyword and one check. The newest check with results is the default,
 * so it's left out of the address.
 */
export function resultsHref(businessId: number, q: { k?: number | null; check?: number | null }): string {
  const p = new URLSearchParams();
  if (q.k) p.set("k", String(q.k));
  if (q.check) p.set("check", String(q.check));
  const s = p.toString();
  return `/local/${businessId}${s ? `?${s}` : ""}`;
}

/** What every page of a business reads. Null when the business isn't this project's. */
export async function loadBusinessPage(project: Project, businessId: string) {
  const scope = projectScope(project);
  const business = await getBusiness(scope, Number(businessId));
  if (!business) return null;
  const [ws, timeZone, keywords, checks, gate, spend] = await Promise.all([currentWorkspace(), currentTimeZone(), listKeywords(scope, [business.id]), listChecks(scope, [business.id], 52), checkGate(project.workspaceId), spendState(project.workspaceId)]);
  // A check stuck posting isn't in flight: the next one closes it, so it mustn't hold the button back.
  const active = checks.find((c) => (c.status === "posting" || c.status === "pending") && !isStalePosting(c)) ?? null;
  const failure = !active && keywords.length ? pageFailure(localFailure(checks[0], business.id, timeZone), gate("local", project.id)) : null;
  const shown = withResults(checks);
  const stats = await checkStats(scope, checks.map((c) => c.id));
  return { project, scope, business, ws, timeZone, keywords, checks, spend, active, failure, shown, stats, showUsd: showsDollarCosts(ws) };
}

export type BusinessPage = NonNullable<Awaited<ReturnType<typeof loadBusinessPage>>>;

/**
 * The top of each of a business's pages: its name, Check now, the tabs, the quiet line, then the
 * check under way or the newest one that failed. `resultsBelow` is false on the tabs that show no results.
 */
export function BusinessTop({ page, resultsBelow = true }: { page: BusinessPage; resultsBelow?: boolean }) {
  const { project, business, keywords, checks, spend, active, failure, shown, showUsd, timeZone } = page;
  const latestDone = shown[0] ?? null;
  const place = [business.address, business.category].filter(Boolean).join(" · ");
  const lastOn = latestDone && formatShortDate(latestDone.finishedAt ?? latestDone.createdAt, timeZone);
  return (
    <>
      <PageHeader
        title={business.title}
        description="Where this Google Maps listing ranks across a grid of points around it, for the searches you choose."
        actions={
          <CheckNowForm
            projectId={project.id}
            businessId={business.id}
            gridSize={business.gridSize}
            keywords={keywords.length}
            busy={!!active}
            // Not the page's main action when a check just failed in a way running another can't fix.
            hasResults={!checkIsMainAction(shown.length > 0, failure)}
            showUsd={showUsd}
            refused={spend.refusal?.message}
          />
        }
      />
      <ModuleTabs tabs={businessTabs(business.id)} />
      <StatusLine
        items={[
          place,
          ...businessStatus({
            gridSize: business.gridSize,
            radiusMiles: business.radiusMiles,
            everyDays: business.scheduled ? CHECK_EVERY_DAYS : null,
            lastChecked: latestDone ? formatDateTimeZoned(latestDone.finishedAt ?? latestDone.createdAt, timeZone) : null,
            failed: !!failure,
          }),
        ]}
      />
      {/* Read from the checks this page loaded, by the rule the project home uses, so the panel and the button agree. */}
      <RunPanel runs={readLocalChecks([business], checks, new Date())} now={new Date()} />
      {failure && (
        <CheckFailureCallout
          title={`${lastTry(failure)} (${formatDateTimeZoned(failure.at, timeZone)})`}
          reason={failure.reason}
          from={lastOn && `${resultsBelow ? "Results below are" : "The latest results are"} from ${lastOn}.`}
          again={failureAgain(failure, "Check now runs it again.")}
          link={failureLink(failure)}
          stuck={failure.stuck}
        />
      )}
    </>
  );
}

/** Which keyword a page shows, as links that keep the rest of the address. */
export function KeywordPicker({ keywords, current, href }: { keywords: LocalKeyword[]; current?: number; href: (keywordId: number) => string }) {
  return (
    <nav aria-label="Keyword" className="mb-3 flex flex-wrap gap-1">
      {keywords.map((k) => (
        <Link
          key={k.id}
          href={href(k.id)}
          prefetch={false}
          aria-current={k.id === current ? "true" : undefined}
          className={cn(
            "flex min-h-7 items-center rounded-md px-2.5 py-1 text-xs transition-colors duration-[120ms] ease-instrument focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
            k.id === current ? "bg-accent-subtle text-accent" : "bg-surface-2/70 text-muted hover:text-fg",
          )}
        >
          {k.keyword}
        </Link>
      ))}
    </nav>
  );
}
