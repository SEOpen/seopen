import { mondayJobTime, zonedJobTime, type WallClock } from "./schedule";

/**
 * When the jobs a person would call a check run on their own, as data. The cron lines live in each
 * module's jobs.ts; job-schedule.test.ts holds this map to them, so a time said on a page can't drift
 * from the time the worker uses. Times are on the schedule's clock (src/lib/schedule.ts) and are said
 * in the workspace's zone.
 */
export type JobRhythm = { every: "day"; at: WallClock } | { every: "monday"; at: WallClock } | { every: "hours"; hours: number };

export const JOB_SCHEDULE = {
  "rank.schedule": { cron: "0 6 * * *", rhythm: { every: "day", at: "06:00" } },
  "local.schedule": { cron: "30 6 * * *", rhythm: { every: "day", at: "06:30" } },
  "audit.schedule": { cron: "30 5 * * 1", rhythm: { every: "monday", at: "05:30" } },
  "ai.run": { cron: "0 7 * * 1", rhythm: { every: "monday", at: "07:00" } },
  "backlinks.snapshot": { cron: "30 7 * * 1", rhythm: { every: "monday", at: "07:30" } },
  "google.gsc.sync": { cron: "0 7 * * *", rhythm: { every: "day", at: "07:00" } },
  "google.ga4.sync": { cron: "20 7 * * *", rhythm: { every: "day", at: "07:20" } },
  "posthog.sync": { cron: "40 7 * * *", rhythm: { every: "day", at: "07:40" } },
  "plausible.sync": { cron: "40 7 * * *", rhythm: { every: "day", at: "07:40" } },
  "umami.sync": { cron: "40 7 * * *", rhythm: { every: "day", at: "07:40" } },
  "indexing.sync": { cron: "15 */4 * * *", rhythm: { every: "hours", hours: 4 } },
  "fixes.daily": { cron: "0 9 * * *", rhythm: { every: "day", at: "09:00" } },
} as const satisfies Record<string, { cron: string; rhythm: JobRhythm }>;

export type ScheduledJob = keyof typeof JOB_SCHEDULE;

/** What a cron line says, read back as a rhythm, or null for one this map has no words for. Pure: the test's half of the bargain. */
export function rhythmOfCron(cron: string): JobRhythm | null {
  const [minute, hour, dayOfMonth, month, weekday] = cron.trim().split(/\s+/);
  if (dayOfMonth !== "*" || month !== "*") return null;
  const everyHours = /^\*\/(\d+)$/.exec(hour);
  if (everyHours && /^\d+$/.test(minute) && weekday === "*") return { every: "hours", hours: Number(everyHours[1]) };
  if (!/^\d+$/.test(minute) || !/^\d+$/.test(hour)) return null;
  const at = `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}` as WallClock;
  if (weekday === "*") return { every: "day", at };
  return weekday === "1" ? { every: "monday", at } : null;
}

/** When a job runs next, in words, in the workspace's zone: "Daily at 06:00 ET", "Mondays at 07:00 ET", "Every 4 hours". */
export function jobRhythmWords(job: ScheduledJob, timeZone: string, now?: Date): string {
  const rhythm: JobRhythm = JOB_SCHEDULE[job].rhythm;
  if (rhythm.every === "hours") return `Every ${rhythm.hours} hours`;
  if (rhythm.every === "day") return `Daily at ${zonedJobTime(rhythm.at, timeZone, now)}`;
  const monday = mondayJobTime(rhythm.at, timeZone, now);
  return `${monday.days} at ${monday.zoned}`;
}
