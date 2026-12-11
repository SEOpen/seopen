"use client";

import { useActionState } from "react";
import { Callout } from "@/components/ui/callout";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { HeaderMessage } from "@/components/ui/header-message";
import { SpendConfirm } from "@/components/ui/spend-confirm";
import { formatUsd } from "@/lib/format";
import { rules } from "@/plan-policy/rules";
import { checkNow, type ActionState } from "../actions";

const keywordCount = (n: number) => `${n} keyword${n === 1 ? "" : "s"}`;

/**
 * "Check now" and "Deep check" in one form, so a pending submit disables both. Check now is the
 * page's primary action and Deep check the quiet one beside it. With no results yet, Check now is
 * what the page is for and runs on one click; after that both ask first, and the question says what
 * the press costs or that the plan covers it. A press that worked is answered in words. The server
 * refuses a second run while one is in flight and says so here. The costs are upper bounds, every
 * keyword rechecked twice; a null cost hides them (plan-covered checks outside the owner's workspace).
 * `refused`: why the plan or the workspace won't run a check. Both buttons are off, with it as their title.
 */
export function CheckNowForm({
  projectId,
  keywords,
  dailyDepth,
  sweepDepth,
  quickUsd,
  deepUsd,
  busy,
  hasResults,
  refused,
}: {
  projectId: number;
  keywords: number;
  dailyDepth: number;
  sweepDepth: number;
  quickUsd: number | null;
  deepUsd: number | null;
  busy: boolean;
  hasResults: boolean;
  refused?: string | null;
}) {
  const [state, action, pending] = useActionState<ActionState, FormData>(checkNow.bind(null, projectId), {});
  const upTo = (usd: number | null) => (usd == null ? "" : ` (up to ${formatUsd(usd, 3)})`);
  // The question always says what the press costs: the most it can spend, or that the plan covers it.
  const costing = (usd: number | null) => (usd == null ? "" : `, up to ${formatUsd(usd, 3)}`);
  const covered = (usd: number | null) => (usd == null && rules.hasPlans ? " It comes with your plan, at no extra cost." : "");
  const again = "Keywords that come back missing or far lower are looked up to twice more, so most checks cost less than this.";
  return (
    <form action={action}>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <SpendConfirm
          name="mode"
          value="deep"
          disabled={busy || !!refused}
          pending={pending}
          confirmLabel="Run deep check"
          question={`Look up ${keywordCount(keywords)} in the top ${sweepDepth} results, with Google's AI answers${costing(deepUsd)}?${covered(deepUsd)}`}
          title={refused ?? `Look up ${keywordCount(keywords)} now in the top ${sweepDepth} results, with Google's AI answers. ${again}`}
        >
          Deep check{upTo(deepUsd)}
        </SpendConfirm>
        {hasResults ? (
          // The page's one primary action. It still asks first: only its look differs from `SpendConfirm`'s.
          <ConfirmSubmit
            variant="primary"
            size="md"
            name="mode"
            value="quick"
            disabled={busy || !!refused}
            pending={pending}
            confirmLabel="Run check"
            question={`Look up ${keywordCount(keywords)} in the top ${dailyDepth} results${costing(quickUsd)}?${covered(quickUsd)}`}
            title={refused ?? `Look up ${keywordCount(keywords)} now in the top ${dailyDepth} results. ${again}`}
          >
            {pending ? "Starting…" : "Check now"}
            {!pending && upTo(quickUsd)}
          </ConfirmSubmit>
        ) : (
          <SpendConfirm name="mode" value="quick" first disabled={busy || !!refused} pending={pending} confirmLabel="Run check" question={`Look up ${keywordCount(keywords)} in the top ${dailyDepth} results${costing(quickUsd)}?${covered(quickUsd)}`} title={refused ?? `Look up ${keywordCount(keywords)} now in the top ${dailyDepth} results. ${again}`}>
            {pending ? "Starting…" : "Check now"}
            {!pending && upTo(quickUsd)}
          </SpendConfirm>
        )}
      </div>
      {/* A press that worked says so at once; the run row above the numbers takes over from here. */}
      {state.ok && !state.error && (
        <HeaderMessage>
          <Callout role="status">{state.ok} It shows above as it runs, and this page updates on its own.</Callout>
        </HeaderMessage>
      )}
      {state.error && (
        <HeaderMessage>
          <Callout role="alert" tone="warn">
            {state.error}
          </Callout>
        </HeaderMessage>
      )}
    </form>
  );
}
