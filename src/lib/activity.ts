/**
 * What is running for a project, as one shape every module's run can be read into: a site audit
 * crawl, a rank check, an AI visibility run, a Local SEO check, a sync. Each module keeps its own
 * rows and its own rule for what is still in flight (src/modules/<key>/activity.ts); this file is the
 * shape they answer in and the words made from it. Pure, so the project home, the sidebar's indicator
 * and a test all read it the same way.
 *
 * Only what is stored is shown. Progress is the counts a module keeps, a usual duration is the
 * project's own finished runs, and where neither exists the reading says less. Nothing here estimates.
 */

export type RunState =
  /** Work is under way and its counts move. */
  | "running"
  /** Asked for, and waiting for the worker to pick it up. */
  | "queued"
  /** Still marked in flight past the point where its module gives up on it. Shown quietly: the next check closes it. */
  | "stuck";

export interface RunProgress {
  done: number;
  total: number;
  /** What is counted, plural: "keywords", "answers", "points", "pages". */
  unit: string;
  /** `total` is a ceiling, not a count: a crawl stops at its page limit or when the site runs out. */
  upTo?: boolean;
}

export interface RunReading {
  /** Unique in a project: "rank", "audit", "ai", "local:12", "sync:gsc". */
  id: string;
  /** What is running, in the words its page uses: "Rank check", "Site audit crawl". */
  label: string;
  /** The page that shows it in full. Never carries a query. */
  href: string;
  state: RunState;
  /** ISO. Null when the module stores no start. */
  startedAt: string | null;
  progress?: RunProgress;
  /** Where in the work it is, when counts don't say: "Reading the results". */
  phase?: string;
  /** How long this project's own finished runs of this kind took, newest first, in ms. Empty with no history. */
  past: number[];
  /** A history load can run for hours in short hops, so nothing refreshes for it: it is listed, not watched. */
  slow?: true;
  /** What the module's own page already says about timing, for a project with no history: "This usually takes a few minutes." */
  timing: string;
}

/** A job that runs on its own, for the list under what is running: when it last finished and when it runs next, in words. */
export interface ScheduleReading {
  id: string;
  label: string;
  href: string;
  /** Off: the project hasn't set it up, or its switch is off. `next` then says so. */
  on: boolean;
  /** When it last brought data in, in words: "Checked Nov 7", "Data to Nov 6". Null when nothing stores it. */
  last: string | null;
  /** "Daily at 06:00 ET", "Weekly on Mondays at 07:00 ET", "Every 4 hours". */
  next: string;
}

const ORDER: Record<RunState, number> = { running: 0, queued: 1, stuck: 2 };

/** Running first, then queued, then stuck; within each, the one that started first. */
export function sortRuns(runs: readonly RunReading[]): RunReading[] {
  return [...runs].sort((a, b) => ORDER[a.state] - ORDER[b.state] || (a.startedAt ?? "").localeCompare(b.startedAt ?? "") || a.id.localeCompare(b.id));
}

/** The runs that count as work under way. A stuck one isn't: nothing is happening on it. */
export function inFlight(runs: readonly RunReading[]): RunReading[] {
  return runs.filter((r) => r.state !== "stuck");
}

/** The runs worth refreshing for: under way, and not a sync that loads history for hours. */
export function watched(runs: readonly RunReading[]): RunReading[] {
  return inFlight(runs).filter((r) => !r.slow);
}

/** How far along, 0 to 1, or null when there is nothing to divide by. */
export function progressRatio(p: RunProgress | undefined): number | null {
  if (!p || p.total <= 0) return null;
  return Math.min(1, Math.max(0, p.done / p.total));
}

const count = (n: number) => n.toLocaleString("en-US");

/** "12 of 54 keywords", or for a ceiling "31 pages so far, of up to 500". */
export function progressWords(p: RunProgress): string {
  return p.upTo ? `${count(p.done)} ${p.unit} so far, of up to ${count(p.total)}` : `${count(p.done)} of ${count(p.total)} ${p.unit}`;
}

/**
 * How long this kind of run usually takes for this project: the middle of its last few finished runs.
 * Null with none to go by, or when the durations aren't usable.
 */
export function usualMs(past: readonly number[]): number | null {
  const usable = past.filter((ms) => Number.isFinite(ms) && ms > 0).slice(0, 5).sort((a, b) => a - b);
  if (!usable.length) return null;
  const mid = Math.floor(usable.length / 2);
  return usable.length % 2 ? usable[mid] : (usable[mid - 1] + usable[mid]) / 2;
}

/** A duration in round words: "about a minute", "about 12 minutes", "about 2 hours". */
export function durationWords(ms: number): string {
  const minutes = ms / 60_000;
  if (minutes < 1.5) return "about a minute";
  if (minutes < 90) return `about ${Math.round(minutes)} minutes`;
  const hours = Math.round(minutes / 60);
  return `about ${hours} ${hours === 1 ? "hour" : "hours"}`;
}

/**
 * What to say about how long it takes: this project's own past runs when there are any, else the
 * line the module's page already uses. Never a countdown, because nothing stores a rate.
 */
export function timingWords(r: Pick<RunReading, "past" | "timing">): string {
  const usual = usualMs(r.past);
  if (usual == null) return r.timing;
  const runs = r.past.filter((ms) => Number.isFinite(ms) && ms > 0).slice(0, 5).length;
  return `Usually ${durationWords(usual)} here, going by the last ${runs === 1 ? "run" : `${runs} runs`}.`;
}

/** "Started 4 minutes ago", "Started just now", "Started 3 hours ago", "Started 2 days ago". Null with no start stored. */
export function startedWords(startedAt: string | null, now: Date): string | null {
  if (!startedAt) return null;
  const minutes = Math.floor((now.getTime() - new Date(startedAt).getTime()) / 60_000);
  if (!Number.isFinite(minutes)) return null;
  if (minutes < 1) return "Started just now";
  if (minutes < 60) return `Started ${minutes} ${minutes === 1 ? "minute" : "minutes"} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `Started ${hours} ${hours === 1 ? "hour" : "hours"} ago`;
  const days = Math.floor(hours / 24);
  return `Started ${days} days ago`;
}

/** The state in a word, for the chip beside a run. */
export function stateWord(state: RunState): string {
  return state === "running" ? "Running" : state === "queued" ? "Queued" : "Didn't finish";
}

/** One line under a run's name: where it is, then when it started. */
export function runLine(r: RunReading, now: Date): string {
  const where = r.state === "stuck" ? "It stopped reporting, so the next check starts fresh" : r.state === "queued" ? "Waiting to start" : r.progress ? progressWords(r.progress) : (r.phase ?? "Under way");
  const started = startedWords(r.startedAt, now);
  return started ? `${where} · ${started}` : where;
}

/**
 * The indicator's words, for a count of runs under way and of sources whose newest check failed:
 * "2 running", "1 running, 1 needs a look", "1 needs a look", "Nothing running".
 */
export function activitySummary(running: number, failed: number): string {
  const parts = [running > 0 ? `${running} running` : null, failed > 0 ? `${failed} ${failed === 1 ? "needs" : "need"} a look` : null].filter(Boolean);
  return parts.length ? parts.join(", ") : "Nothing running";
}
