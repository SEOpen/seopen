import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Summary } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { MetricHelp } from "@/components/ui/metric-help";
import { PageHeader } from "@/components/ui/page-header";
import { PlanFeature, PlanFeatureCard } from "@/components/ui/plan-feature";
import { creditsFor, isFree, isInternal, showsDollarCosts } from "@/lib/billing/gates";
import { checkGate } from "@/lib/billing/check-gate";
import { spendBlock, spendState } from "@/lib/billing/spend";
import { plainAiFailure } from "@/lib/dataforseo/failure-copy";
import { formatShortDate } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { promptsDescription, promptsFigures, promptsSentence } from "@/modules/ai/brief";
import { AddPrompts } from "@/modules/ai/components/add-prompts";
import { AiStatusLine, AiTabs, RunStatus } from "@/modules/ai/components/chrome";
import { PromptTable, type PromptTableRow } from "@/modules/ai/components/prompt-table";
import { RunButton } from "@/modules/ai/components/run-controls";
import { activeRun, getPromptTable } from "@/modules/ai/data";
import { namesBrand } from "@/modules/ai/detect";
import { LLM_MENTIONS_COST_USD, RUNS_PER_MONTH } from "@/modules/ai/platforms";
import { monthlyCost } from "@/modules/ai/prompts";
import { costRates, estimateRun, loadBrands } from "@/modules/ai/run";

export const metadata = { title: "Tracked prompts" };

export default async function AiPromptsPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const [ws, gate, spend, researchBlock, table, rates, estimate, running, brands, timeZone] = await Promise.all([
    currentWorkspace(),
    checkGate(project.workspaceId),
    spendState(project.workspaceId),
    spendBlock(project.workspaceId, { research: true }),
    getPromptTable(projectScope(project)),
    costRates(project.workspaceId),
    estimateRun(project),
    activeRun(projectScope(project)),
    loadBrands(project),
    currentTimeZone(),
  ]);
  const active = table.filter((r) => r.prompt.active).map((r) => r.prompt);
  // The plan policy says whether this workspace sees dollar estimates: every one on a copy without plans.
  const showCost = showsDollarCosts(ws);
  // The weekly LLM Mentions task is a fixed cost per project with any active prompt.
  const mentionsMonthly = LLM_MENTIONS_COST_USD * RUNS_PER_MONTH;
  const currentMonthly = monthlyCost(active, rates) + (active.length ? mentionsMonthly : 0);

  const rows: PromptTableRow[] = table.map(({ prompt, results, aio }) => {
    const cells = Object.fromEntries(
      Object.entries(results).map(([k, v]) => [k, v && { status: v.status, mentioned: v.mentioned, cited: v.cited, position: v.position, error: v.status !== "failed" ? null : isInternal(ws) && v.error ? v.error : plainAiFailure(v.error) }]),
    );
    const done = prompt.platforms.map((p) => results[p]).filter((r) => r?.status === "done");
    return {
      id: prompt.id,
      prompt: prompt.prompt,
      keyword: prompt.keyword,
      topic: prompt.topic,
      branded: namesBrand(prompt.prompt, brands[0]),
      active: prompt.active,
      platforms: prompt.platforms,
      results: cells,
      aio: aio && { present: aio.present, cited: aio.cited, day: formatShortDate(aio.createdAt, timeZone) },
      mentionedOn: done.filter((r) => r?.mentioned).length,
      citedOn: done.filter((r) => r?.cited).length,
      checkedOn: done.length,
    };
  });

  const free = isFree(ws);
  // With answers still to come, Run now is what the page is for; after that, adding prompts is.
  const runFirst = !rows.some((r) => r.checkedOn > 0);
  const addDescription = showCost ? "Questions are asked weekly. The cost estimate uses the average cost of past answers per platform." : "Questions are asked weekly on each platform you pick.";
  const addForm = (
    <AddPrompts
      projectId={project.id}
      // Costs are internal, so a customer's browser doesn't get them even unshown.
      rates={showCost ? rates : { perAnswer: {}, aio: 0 }}
      currentMonthly={showCost ? currentMonthly : 0}
      fixedMonthly={showCost && !active.length ? mentionsMonthly : 0}
      ownDomains={brands[0].domains}
      topics={[...new Set(table.map((r) => r.prompt.topic).filter((t): t is string => !!t))].sort((a, b) => a.localeCompare(b))}
      showCost={showCost}
      // Suggest prompts spends research credits, so it's off when they or the ceiling run out.
      suggestRefused={(spend.refusal ?? researchBlock)?.message ?? null}
    />
  );

  return (
    <>
      <PageHeader
        title="Tracked prompts"
        description="The questions asked on each AI assistant every week, and whether the latest answer to each names or cites you."
        actions={
          // Free with nothing tracked has nothing to run, so it's offered none.
          free && !rows.length ? undefined : (
            <>
              <RunButton
                projectId={project.id}
                estimateUsd={showCost ? estimate.usd : null}
                credits={creditsFor(estimate.usd)}
                answers={estimate.answers}
                disabled={!!running}
                // The plan's refusal first: Free has no spend banner, but it asks no AI questions either.
                // Then research credits, which a run started by hand uses.
                refused={(gate("ai", project.id) ?? spend.refusal ?? researchBlock)?.message}
                first={runFirst}
              />
              {/* Goes to the form folded above the table. A plain anchor: Next's Link ignores a click to the hash already in the URL. With no prompts the form is already open below. */}
              {!free && rows.length > 0 && (
                <a href="#add-prompts" className={buttonVariants({ variant: runFirst ? "secondary" : "primary" })}>
                  Add prompts
                </a>
              )}
            </>
          )
        }
      />
      <AiTabs />
      <AiStatusLine scope={projectScope(project)} lead={[free && !rows.length ? null : promptsDescription(active.length, showCost ? currentMonthly : null)]} />
      <RunStatus scope={projectScope(project)} canRun={active.length > 0} />

      {rows.length ? (
        <>
          <Briefing sentence={promptsSentence(rows)}>
            {promptsFigures(rows).map((f) => (
              <FigureView key={f.id} data={f} />
            ))}
          </Briefing>
          {/* Folded above the table, where the header's Add prompts points, so the table is what the page shows first. Free keeps its plan card under the table. */}
          {!free && (
            <details id="add-prompts" className="group panel mt-6 scroll-mt-6">
              <Summary className="flex-wrap gap-x-3 gap-y-0.5 px-4 py-3">
                <span className="text-[15px] font-medium">Add prompts</span>
                <span className="basis-full pl-5 text-[13px] text-muted @2xl/main:basis-auto @2xl/main:pl-0">{addDescription}</span>
              </Summary>
              <div className="border-t border-line-soft p-4">{addForm}</div>
            </details>
          )}
          <p className="mt-4 mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted">
            Select prompts to set their topic or delete them.
            <span className="inline-flex items-center gap-1.5">
              What the marks mean
              <MetricHelp label="the marks in the table">
                A tick means your brand is named in the latest answer, and #2 means it was named second among tracked brands. A cross means it wasn&apos;t named. “Cited” means a source in the answer links to your
                site. A dash means the prompt isn&apos;t asked there. “Branded” means the prompt itself names your brand, and Overview leaves those out by default.
              </MetricHelp>
            </span>
          </p>
          <PromptTable projectId={project.id} rows={rows} />
          {free && (
            <div className="mt-8 max-w-2xl">
              <PlanFeatureCard title="Add prompts" module="ai" />
            </div>
          )}
        </>
      ) : free ? (
        <PlanFeature module="ai" />
      ) : (
        <>
          <EmptyState title="No tracked prompts yet" description="Add the questions your customers ask an AI assistant below, or let SEOpen suggest some from your keywords. Each is asked every week." />
          <Card className="mt-6">
            <CardHeader title="Add prompts" description={addDescription} />
            <CardBody>{addForm}</CardBody>
          </Card>
        </>
      )}
    </>
  );
}
