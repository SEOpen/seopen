import Link from "next/link";
import { ActionForm } from "@/components/ui/action-form";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Summary } from "@/components/ui/disclosure";
import type { ActionResult } from "@/lib/action-result";
import { ISSUES } from "@/modules/audit/taxonomy";
import { dismissAction, markAppliedAction, reopenAction, verifyAction } from "../actions";
import { APPLY_LABEL, STATUS_WORD } from "../brief";
import { beforeLine, coversLine, fixDef, fixTitle, isGscCode, isManualCode, progressLine, proposedForPeople, shortCommit, type FixKind } from "../catalog";
import { CheckNowForm } from "../check-now-form";
import { googleAiSentence, type CheckpointAi } from "../google-ai";
import type { Fix, FixStatus } from "../queries";
import { refreshHref, refreshesPage } from "../refresh";
import { latestResult, measuringLine, storedResult, visitsSentence } from "../results";
import type { CheckpointVisits, VisitsSource } from "../visits";

export const KIND_LABEL: Record<FixKind, string> = { code: "In the code", content: "Needs writing", hosting: "Hosting" };

const detail = "max-w-[72ch] [overflow-wrap:anywhere]";

/**
 * One fix as one row: what it is, where and what was found on one line, its state, and the one thing
 * to do next. Everything else a fix can say (the advice, what the live check saw, when its numbers
 * come, its results, its commit, the lesser actions) opens under the row, so a hundred fixes read as
 * a list and not as a hundred paragraphs. The action sits outside the fold: it is a button, and a
 * button inside a summary would open the fold as well.
 */
export function FixRow({ fix, projectId, reports, visits, visitsSource, ai, covers, timeZone }: { fix: Fix; projectId: number; reports: boolean; visits?: Record<string, CheckpointVisits>; visitsSource: VisitsSource; ai?: Record<string, CheckpointAi>; covers?: string[]; timeZone: string }) {
  const status = STATUS_WORD[fix.status as FixStatus] ?? STATUS_WORD.open;
  const alsoCovers = coversLine(covers ?? []);
  const latest = reports ? latestResult(fix.results) : null;
  const latestVisits = latest ? visits?.[String(latest.days)] : undefined;
  const latestAi = latest && ai?.[String(latest.days)] ? googleAiSentence(latest, ai[String(latest.days)]) : null;
  const seen = progressLine(fix, timeZone);
  const measuring = measuringLine(fix);
  const manual = isManualCode(fix.code);
  const finding = beforeLine(fix);
  const result = latest ? storedResult(latest, fix.results).sentence : null;
  // Only a check the audit ran has a page there to go back to.
  const auditIssue = !manual && !isGscCode(fix.code) && ISSUES[fix.code] ? `/audit/issues/${fix.code}` : null;
  return (
    <li className="flex flex-wrap items-start gap-x-4 gap-y-2 py-3">
      <details className="group min-w-0 flex-[1_1_20rem]">
        <Summary className="items-start rounded-sm [&>svg]:mt-[3px]">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-sm font-medium">{fixTitle(fix.code)}</span>
              {/* On To fix every row is in that state, so the chip would only repeat the tab. */}
              {fix.status !== "open" && <Badge tone={status.tone}>{status.label}</Badge>}
              {!manual && <Badge>{KIND_LABEL[fixDef(fix.code).kind]}</Badge>}
            </span>
            <span className="truncate text-[13px] text-secondary group-open:hidden">{finding}</span>
            {result && <span className="line-clamp-2 text-[13px] text-fg group-open:hidden">{result}</span>}
          </span>
        </Summary>
        <div className="mt-2 ml-5 flex flex-col gap-2">
          <p className={`${detail} text-sm text-secondary`}>{finding}</p>
          {alsoCovers && <p className={`${detail} text-xs text-muted`}>{alsoCovers}</p>}
          {fix.status === "open" && <p className={`${detail} text-sm`}>{proposedForPeople(fix.code, fix.url)}</p>}
          {seen && <p className={`${detail} text-xs text-muted`}>{seen}</p>}
          {measuring && <p className={`${detail} text-xs text-muted`}>{measuring}</p>}
          {result && <p className={`${detail} text-sm`}>{result}</p>}
          {latest && latestVisits && <p className={`${detail} text-sm text-secondary`}>{visitsSentence(latest, latestVisits, visitsSource)}</p>}
          {latestAi && <p className={`${detail} text-sm text-secondary`}>{latestAi}</p>}
          {fix.appliedCommit && (
            <p className={`${detail} text-xs text-muted`}>
              Commit <span className="data">{shortCommit(fix.appliedCommit)}</span>
            </p>
          )}
          <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
            {(fix.status === "open" || fix.status === "applied") && <RowAction action={dismissAction.bind(null, projectId)} id={fix.id} label="Dismiss" quiet />}
            {refreshesPage(fix.code) && (
              <ButtonLink href={refreshHref(fix.url)} size="sm" variant="ghost">
                Refresh this page
              </ButtonLink>
            )}
            {auditIssue && (
              <Link href={auditIssue} className="inline-flex h-[30px] items-center rounded-md px-3 text-[13px] font-medium text-secondary underline-offset-3 hover:text-fg hover:underline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent">
                See it in the audit
              </Link>
            )}
          </div>
        </div>
      </details>
      <div className="flex shrink-0 flex-col items-end gap-2">
        {fix.status === "open" && <RowAction action={markAppliedAction.bind(null, projectId)} id={fix.id} label={APPLY_LABEL} />}
        {(fix.status === "applied" || fix.status === "live") && <CheckNowForm action={verifyAction.bind(null, projectId)} id={fix.id} />}
        {fix.status === "dismissed" && !manual && <RowAction action={reopenAction.bind(null, projectId)} id={fix.id} label="Put back" />}
      </div>
    </li>
  );
}

function RowAction({ action, id, label, quiet }: { action: (form: FormData) => Promise<ActionResult>; id: number; label: string; quiet?: boolean }) {
  return (
    <ActionForm action={action} align={quiet ? "start" : "end"}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant={quiet ? "ghost" : "secondary"}>
        {label}
      </Button>
    </ActionForm>
  );
}
