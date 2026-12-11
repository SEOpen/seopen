import Link from "next/link";
import { progressRatio, runLine, stateWord, timingWords, type RunReading } from "@/lib/activity";
import { cn } from "@/lib/utils";
import { Badge } from "./badge";

const linkFocus = "rounded-sm focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * One run under way: its name as a link to its page, a chip for its state, where it is and when it
 * started, a quiet track when it keeps a count, and what this project's runs usually take. The track
 * is neutral: running is a state, not a number that moved, so it takes no blue and no green.
 * `compact` is for the sidebar's panel, which leaves the timing line out.
 */
export function RunRow({ run, now, compact = false }: { run: RunReading; now: Date; compact?: boolean }) {
  const ratio = run.state === "running" ? progressRatio(run.progress) : null;
  return (
    <li className={cn("flex flex-col gap-1.5", compact ? "py-2" : "py-3")}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Link href={run.href} prefetch={false} className={cn("min-w-0 text-sm font-medium text-fg underline-offset-3 hover:underline [overflow-wrap:anywhere]", linkFocus)}>
          {run.label}
        </Link>
        <Badge tone={run.state === "running" ? "accent" : "neutral"}>{stateWord(run.state)}</Badge>
      </div>
      <p className="text-xs text-secondary">{runLine(run, now)}</p>
      {ratio != null && (
        <div role="progressbar" aria-label={`${run.label} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="h-1 w-full max-w-md overflow-hidden rounded-sm bg-surface-2">
          <div className="h-full rounded-sm bg-secondary transition-[width] duration-[180ms] ease-instrument" style={{ width: `${Math.round(ratio * 100)}%` }} />
        </div>
      )}
      {!compact && run.state !== "stuck" && <p className="text-xs text-muted">{timingWords(run)}</p>}
    </li>
  );
}

/** The runs under way, one row each, split by soft hairlines. Nothing when there are none: the caller says what an empty list means. */
export function RunList({ runs, now, compact = false, className }: { runs: readonly RunReading[]; now: Date; compact?: boolean; className?: string }) {
  if (!runs.length) return null;
  return (
    <ul className={cn("divide-y divide-line-soft", className)}>
      {runs.map((r) => (
        <RunRow key={r.id} run={r} now={now} compact={compact} />
      ))}
    </ul>
  );
}
