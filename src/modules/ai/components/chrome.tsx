import { CheckFailureCallout } from "@/components/ui/check-failure-callout";
import { moduleTabs } from "@/components/shell/nav-model";
import { RunPanel } from "@/components/ui/run-panel";
import { StatusLine } from "@/components/ui/status-line";
import { PageHeader } from "@/components/ui/page-header";
import { PlanFeature } from "@/components/ui/plan-feature";
import { ModuleTabs } from "@/components/ui/tabs";
import { checkGate } from "@/lib/billing/check-gate";
import { isFree, isInternal, showsDollarCosts } from "@/lib/billing/gates";
import { failureAgain, failureLink, pageFailure, withoutRetryAdvice } from "@/lib/check-failure";
import { formatDateTimeZoned, formatShortDate, formatUsd } from "@/lib/format";
import { jobRhythmWords } from "@/lib/job-schedule";
import type { ProjectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { aiRuns } from "../activity";
import { AI_NOT_ON_FREE } from "../brief";
import { activeRun, latestAnswerAt, listPrompts, listRuns } from "../data";
import { aiFailure, aiRunAgain, aiRunLabel } from "../failure";
import { PLATFORMS } from "../platforms";

/**
 * Whether the plan panel stands in for an AI visibility page: the plan asks no AI questions and nothing
 * is tracked, so the page would be empty with no reason given. The same rule as the Overview's. Never
 * on a copy without plans.
 */
export async function aiNeedsPlan(scope: ProjectScope): Promise<boolean> {
  const [ws, prompts] = await Promise.all([currentWorkspace(), listPrompts(scope)]);
  return isFree(ws) && !prompts.length;
}

/** An AI visibility page on a plan that doesn't include it: its own title and tabs, then what the paid plan adds. */
export function AiLocked({ title, description }: { title: string; description: string }) {
  return (
    <>
      <PageHeader title={title} description={description} />
      <AiTabs />
      <PlanFeature module="ai" />
    </>
  );
}

export function AiTabs() {
  return (
    <ModuleTabs tabs={moduleTabs("/ai")} />
  );
}

const ASSISTANTS = new Intl.ListFormat("en-US", { type: "conjunction" }).format(PLATFORMS.map((p) => p.label));

/**
 * Where the AI pages' numbers come from, when the answers are from and when the next run is, on the
 * quiet line under the tabs. `answersAt`: when the page already knows, so two parts of it can't name
 * two dates. `lead` goes first, for what only one tab can say. Free asks no AI questions, so it is
 * promised no weekly run.
 */
export async function AiStatusLine({ scope, answersAt, lead = [] }: { scope: ProjectScope; answersAt?: Date | null; lead?: readonly (string | null | false)[] }) {
  const [ws, timeZone, running, [newest], latest] = await Promise.all([currentWorkspace(), currentTimeZone(), activeRun(scope), listRuns(scope, 1), answersAt === undefined ? latestAnswerAt(scope) : answersAt]);
  const failure = !running && newest ? aiFailure({ status: newest.status, error: newest.error, createdAt: newest.startedAt }, timeZone) : null;
  return (
    <StatusLine
      items={[
        ...lead,
        ASSISTANTS,
        aiRunLabel(latest ? formatDateTimeZoned(latest, timeZone) : null, failure),
        isFree(ws) ? `${AI_NOT_ON_FREE.charAt(0).toUpperCase()}${AI_NOT_ON_FREE.slice(1)}` : `Runs ${jobRhythmWords("ai.run", timeZone)}`,
      ]}
    />
  );
}

/**
 * The run in flight, in the panel every module uses (it refreshes the page on its own), or the last
 * run's failure. `canRun`: whether this page has a Run now that could start one. `answersAt`: when the
 * answers on this page are from, if the page already knows, so its header and this can't name two dates.
 */
export async function RunStatus({ scope, canRun = true, answersAt }: { scope: ProjectScope; canRun?: boolean; answersAt?: Date | null }) {
  const [run, timeZone] = await Promise.all([activeRun(scope), currentTimeZone()]);
  if (run) {
    const ws = await currentWorkspace();
    const now = new Date();
    const runs = await aiRuns(scope, now);
    // The dollar estimate is for workspaces the plan policy shows costs to. Null, not an empty fragment, so the panel draws no empty line.
    return (
      <RunPanel runs={runs} now={now} seconds={5}>
        {showsDollarCosts(ws) ? `Estimated ${formatUsd(run.estimatedCostUsd, 3)} for this run.` : null}
      </RunPanel>
    );
  }
  const [last] = await listRuns(scope, 1);
  if (last?.status === "failed") {
    const [ws, gate, latest] = await Promise.all([currentWorkspace(), checkGate(scope.workspaceId), answersAt === undefined ? latestAnswerAt(scope) : answersAt]);
    const failure = pageFailure(aiFailure({ status: last.status, error: last.error, createdAt: last.startedAt }, timeZone), gate("ai", scope.projectId))!;
    const reason = isInternal(ws) && last.error ? last.error : canRun ? failure.reason : withoutRetryAdvice(failure.reason);
    return (
      <CheckFailureCallout
        title={`Last run failed (${formatDateTimeZoned(last.startedAt, timeZone)})`}
        reason={reason}
        from={latest && `Answers are from ${formatShortDate(latest, timeZone)}.`}
        again={failureAgain(failure, canRun ? aiRunAgain(last.error) : null)}
        link={failureLink(failure)}
      />
    );
  }
  return null;
}

export { Bar } from "./bar";
