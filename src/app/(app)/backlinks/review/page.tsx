import { Suspense } from "react";
import { ApiError } from "@/components/api-error";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { Button, ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Summary } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { PageSkeleton } from "@/components/ui/page-skeleton";
import { currentTimeZone } from "@/lib/workspace/current";
import { getBacklinks, getReferringDomains, LIST_LIMIT, listDecisions, pendingUsd } from "@/modules/backlinks/api";
import { freshnessOf, reviewFigures, reviewSentence } from "@/modules/backlinks/brief";
import { BacklinksHeader, BacklinksInvalid, CostNote, FilterPills, onFreePlan, param, resolveTarget, RunNeeded, statusPart, targetLabel, wantsRun } from "@/modules/backlinks/header";
import { buildReview, ELEVATED_SPAM, REVIEW_LABELS, type ReviewLabel } from "@/modules/backlinks/logic";
import { ReviewTable, type ReviewTableRow } from "@/modules/backlinks/review-table";

export const metadata = { title: "Link review" };

const LEAD = "Linking domains scored for risk with simple, visible rules, so you can mark the ones to disavow and download the file for Google.";

export default async function ToxicPage({ searchParams }: PageProps<"/backlinks/review">) {
  const sp = await searchParams;
  const { target, invalid, project, isProjectDomain, workspaceId } = await resolveTarget(sp.q);
  if (invalid) return <BacklinksInvalid invalid={invalid} title={"Link review"} description={LEAD} />;
  if (!target) return <NoProject />;
  const l = param(sp.label);
  const label = l === "risky" || l === "review" || l === "ok" || l === "all" ? l : "flagged";
  const projectId = isProjectDomain ? project!.id : null;

  return (
    <Suspense
      fallback={
        <>
          <Header target={target} projectId={projectId} status={[target]} loading />
          <PageSkeleton header={false} shape="report" label="Loading the link review" />
        </>
      }
    >
      <Review target={target} label={label} workspaceId={workspaceId} projectId={projectId} run={!(await onFreePlan()) && (await wantsRun(sp.run))} />
    </Suspense>
  );
}

/**
 * `disavowCount`: how many domains are marked, once the page has read them. With none marked the file
 * would be empty, so the button is off and says why. Before the count is known it stays on, as it was.
 */
function Header({ target, projectId, status, loading, disavowCount }: { target: string; projectId: number | null; status: readonly (string | null)[]; loading?: boolean; disavowCount?: number | null }) {
  return (
    <>
      <BacklinksHeader
        title="Link review"
        loading={loading}
        description={LEAD}
        status={status}
        target={target}
        actions={
          !projectId ? undefined : disavowCount === 0 ? (
            <Button type="button" variant="secondary" disabled>
              Download disavow.txt
            </Button>
          ) : (
            // A file, not a page: never prefetched, and the browser saves it.
            <ButtonLink href={`/backlinks/review/disavow?project=${projectId}`} prefetch={false} variant="secondary" download>
              Download disavow.txt
            </ButtonLink>
          )
        }
      />
      {!projectId && (
        <div className="mb-4">
          <Callout title="Read-only review">Keep and disavow decisions are saved per project, so they are only available for your current project&apos;s domain.</Callout>
        </div>
      )}
    </>
  );
}

async function Review({ target, label, workspaceId, projectId, run }: { target: string; label: ReviewLabel | "flagged" | "all"; workspaceId: number; projectId: number | null; run: boolean }) {
  let domains, links;
  try {
    [domains, links] = await Promise.all([
      getReferringDomains(target, { workspaceId, projectId, run }),
      getBacklinks(target, { onePerDomain: true, workspaceId, projectId, limit: LIST_LIMIT, run }),
    ]);
  } catch (e) {
    return (
      <>
        <Header target={target} projectId={projectId} status={[targetLabel(target, projectId != null)]} />
        <ApiError error={e} />
      </>
    );
  }
  if ("pending" in domains || "pending" in links) {
    return (
      <>
        <Header target={target} projectId={projectId} status={[targetLabel(target, projectId != null), "Not loaded yet", "Kept 7 days once loaded"]} />
        <RunNeeded what="The link review" target={target} costUsd={pendingUsd([domains, links])} basePath="/backlinks/review" params={{ q: target, label: label === "flagged" ? undefined : label }} ttl="7 days" />
      </>
    );
  }
  const decisions = projectId ? await listDecisions({ workspaceId, projectId }) : [];
  const decided = new Map(decisions.map((d) => [d.domain, d.decision as "keep" | "disavow"]));
  const review = buildReview(domains.data.items, links.data.items);
  const counts = { risky: 0, review: 0, ok: 0 };
  for (const r of review) counts[r.label]++;
  const disavowCount = projectId ? decisions.filter((d) => d.decision === "disavow").length : null;
  const timeZone = await currentTimeZone();

  const rows: ReviewTableRow[] = review
    .filter((r) => (label === "flagged" ? r.label !== "ok" : label === "all" ? true : r.label === label))
    .map((r) => ({
      domain: r.domain,
      label: r.label,
      labelText: REVIEW_LABELS[r.label],
      score: r.score,
      reasons: r.reasons.join(" · "),
      spamScore: r.spamScore,
      rank: r.rank,
      backlinks: r.backlinks,
      anchor: r.anchor,
      urlFrom: r.urlFrom,
      decision: decided.get(r.domain) ?? null,
    }));

  return (
    <>
      <Header target={target} projectId={projectId} status={[targetLabel(target, projectId != null), statusPart(freshnessOf([domains.meta, links.meta], timeZone)), "Kept 7 days"]} disavowCount={disavowCount} />
      {review.length === 0 ? (
        <EmptyState title="No linking domains to review" description={`The link index has no domains linking to ${target}, so there is nothing to score. Check the spelling, or look up another domain in the box above.`} />
      ) : (
        <>
          <Briefing sentence={reviewSentence(counts, disavowCount)}>
            {reviewFigures(counts, disavowCount).map((f) => (
              <FigureView key={f.id} data={f} />
            ))}
          </Briefing>
          <div className="mt-6">
            <ReviewTable
              rows={rows}
              projectId={projectId}
              filename={`link-review-${target}`}
              toolbar={
                <FilterPills
                  basePath="/backlinks/review"
                  params={{ q: target, label: label === "flagged" ? undefined : label }}
                  name="label"
                  label="Risk"
                  options={[
                    { value: "flagged", label: "Risky + to review" },
                    { value: "risky", label: REVIEW_LABELS.risky },
                    { value: "review", label: REVIEW_LABELS.review },
                    { value: "ok", label: REVIEW_LABELS.ok },
                    { value: "all", label: "All" },
                  ]}
                />
              }
            />
          </div>
        </>
      )}
      {disavowCount === 0 && <p className="mt-3 text-xs text-muted">Nothing is marked disavow yet, so there is no file to download. Mark a domain with Disavow in its row.</p>}
      <details className="group mt-3 text-xs text-muted">
        <Summary className="w-fit">How the score works</Summary>
        <p className="mt-2 max-w-3xl">
          Each rule adds points: provider spam score of 60+ (+40) or {ELEVATED_SPAM}–59 (+20); a TLD common in link networks such as .shop, .site or .online (+20); a spammy
          anchor (SEO/backlink sellers, casino, pills, loans…) (+25); 50+ links from one domain (+15); three or more linking domains on the same /24 subnet, ignoring shared CDNs like Cloudflare (+15);
          domain strength under 10 of 1,000 (+10). 50+ is Risky, 25–49 is To review, and anything lower is OK. Only disavow links you didn&apos;t build and can&apos;t get removed; Google ignores
          most spam on its own.
        </p>
      </details>
      <CostNote metas={[domains.meta, links.meta]} ttl="7 days" />
    </>
  );
}
