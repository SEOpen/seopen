import { describe, expect, it } from "vitest";
import { coreJobs } from "./jobs/registry";
import { JOB_SCHEDULE, jobRhythmWords, rhythmOfCron, type ScheduledJob } from "./job-schedule";

describe("JOB_SCHEDULE", () => {
  const byName = new Map(coreJobs.map((j) => [j.name, j]));

  it("says the cron line each job really has", () => {
    for (const [name, entry] of Object.entries(JOB_SCHEDULE)) {
      expect(byName.get(name)?.cron, name).toBe(entry.cron);
    }
  });

  it("says each cron line as the rhythm it is", () => {
    for (const [name, entry] of Object.entries(JOB_SCHEDULE)) expect(rhythmOfCron(entry.cron), name).toEqual(entry.rhythm);
  });
});

describe("rhythmOfCron", () => {
  it("reads a daily, a Monday and an every-few-hours line", () => {
    expect(rhythmOfCron("0 6 * * *")).toEqual({ every: "day", at: "06:00" });
    expect(rhythmOfCron("30 5 * * 1")).toEqual({ every: "monday", at: "05:30" });
    expect(rhythmOfCron("15 */4 * * *")).toEqual({ every: "hours", hours: 4 });
  });

  it("has no words for a line it doesn't know how to say", () => {
    for (const cron of ["*/2 * * * *", "0 6 1 * *", "0 6 * * 3", "0 6 * 2 *", "* * * * *"]) expect(rhythmOfCron(cron), cron).toBeNull();
  });
});

describe("jobRhythmWords", () => {
  const now = new Date("2026-11-10T15:00:00Z");
  const words = (job: ScheduledJob, zone = "America/New_York") => jobRhythmWords(job, zone, now);

  it("says the time in the workspace's zone", () => {
    expect(words("rank.schedule")).toBe("Daily at 06:00 ET");
    expect(words("rank.schedule", "Europe/London")).toBe("Daily at 11:00 GMT");
    expect(words("google.ga4.sync")).toBe("Daily at 07:20 ET");
  });

  it("names the day a weekly job lands on there", () => {
    expect(words("ai.run")).toBe("Mondays at 07:00 ET");
    expect(words("ai.run", "Pacific/Auckland")).toMatch(/^Tuesdays at 01:00 /);
  });

  it("says a job that runs through the day as how often", () => {
    expect(words("indexing.sync")).toBe("Every 4 hours");
  });
});
