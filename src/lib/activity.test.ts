import { describe, expect, it } from "vitest";
import { activitySummary, durationWords, inFlight, watched, progressRatio, progressWords, runLine, sortRuns, startedWords, stateWord, timingWords, usualMs, type RunReading } from "./activity";

const run = (over: Partial<RunReading>): RunReading => ({ id: "rank", label: "Rank check", href: "/rank", state: "running", startedAt: "2026-11-10T12:00:00Z", past: [], timing: "This usually takes a few minutes.", ...over });
const NOW = new Date("2026-11-10T12:04:30Z");

describe("sortRuns", () => {
  it("puts running first, then queued, then stuck, oldest start first in each", () => {
    const runs = [
      run({ id: "stuck", state: "stuck", startedAt: "2026-11-01T00:00:00Z" }),
      run({ id: "queued", state: "queued", startedAt: "2026-11-10T12:03:00Z" }),
      run({ id: "later", startedAt: "2026-11-10T12:02:00Z" }),
      run({ id: "first", startedAt: "2026-11-10T12:00:00Z" }),
    ];
    expect(sortRuns(runs).map((r) => r.id)).toEqual(["first", "later", "queued", "stuck"]);
  });

  it("leaves its input alone and keeps a steady order when starts tie", () => {
    const runs = [run({ id: "b" }), run({ id: "a" })];
    expect(sortRuns(runs).map((r) => r.id)).toEqual(["a", "b"]);
    expect(runs.map((r) => r.id)).toEqual(["b", "a"]);
  });
});

describe("inFlight", () => {
  it("doesn't count a stuck run as work under way", () => {
    expect(inFlight([run({ id: "a" }), run({ id: "b", state: "queued" }), run({ id: "c", state: "stuck" })]).map((r) => r.id)).toEqual(["a", "b"]);
  });
});

describe("watched", () => {
  it("leaves out a stuck run and a sync, which loads history for hours", () => {
    expect(watched([run({ id: "a" }), run({ id: "b", state: "stuck" }), run({ id: "sync:gsc", slow: true })]).map((r) => r.id)).toEqual(["a"]);
  });
});

describe("progress", () => {
  it("is done over total, held between nothing and all", () => {
    expect(progressRatio({ done: 12, total: 48, unit: "keywords" })).toBe(0.25);
    expect(progressRatio({ done: 60, total: 48, unit: "keywords" })).toBe(1);
    expect(progressRatio({ done: -1, total: 48, unit: "keywords" })).toBe(0);
  });

  it("is nothing without a total to divide by", () => {
    expect(progressRatio(undefined)).toBeNull();
    expect(progressRatio({ done: 0, total: 0, unit: "keywords" })).toBeNull();
  });

  it("says a count as done of total, and a ceiling as a ceiling", () => {
    expect(progressWords({ done: 12, total: 54, unit: "keywords" })).toBe("12 of 54 keywords");
    expect(progressWords({ done: 1240, total: 5000, unit: "pages", upTo: true })).toBe("1,240 pages so far, of up to 5,000");
  });
});

describe("usualMs", () => {
  it("is the middle of the last five finished runs", () => {
    expect(usualMs([60_000, 240_000, 180_000])).toBe(180_000);
    expect(usualMs([60_000, 120_000])).toBe(90_000);
    expect(usualMs([1, 2, 3, 4, 5, 600_000])).toBe(3);
  });

  it("has nothing to say with no history, or with durations that make no sense", () => {
    expect(usualMs([])).toBeNull();
    expect(usualMs([0, -5, Number.NaN])).toBeNull();
  });
});

describe("durationWords", () => {
  it("rounds to what a person would say", () => {
    expect(durationWords(20_000)).toBe("about a minute");
    expect(durationWords(89_000)).toBe("about a minute");
    expect(durationWords(4 * 60_000 + 20_000)).toBe("about 4 minutes");
    expect(durationWords(89 * 60_000)).toBe("about 89 minutes");
    expect(durationWords(95 * 60_000)).toBe("about 2 hours");
    expect(durationWords(60 * 60_000 * 1.6)).toBe("about 2 hours");
    expect(durationWords(100 * 60_000 - 60_000 * 9)).toBe("about 2 hours");
  });
});

describe("timingWords", () => {
  it("goes by the project's own runs when it has any", () => {
    expect(timingWords(run({ past: [5 * 60_000] }))).toBe("Usually about 5 minutes here, going by the last run.");
    expect(timingWords(run({ past: [5 * 60_000, 7 * 60_000, 6 * 60_000] }))).toBe("Usually about 6 minutes here, going by the last 3 runs.");
  });

  it("falls back to the line the module's page already uses, never a made-up number", () => {
    expect(timingWords(run({ past: [] }))).toBe("This usually takes a few minutes.");
    expect(timingWords(run({ past: [0] }))).toBe("This usually takes a few minutes.");
  });
});

describe("startedWords", () => {
  it("counts in the unit that fits", () => {
    expect(startedWords("2026-11-10T12:04:10Z", NOW)).toBe("Started just now");
    expect(startedWords("2026-11-10T12:03:20Z", NOW)).toBe("Started 1 minute ago");
    expect(startedWords("2026-11-10T12:00:00Z", NOW)).toBe("Started 4 minutes ago");
    expect(startedWords("2026-11-10T09:00:00Z", NOW)).toBe("Started 3 hours ago");
    expect(startedWords("2026-11-10T11:00:00Z", NOW)).toBe("Started 1 hour ago");
    expect(startedWords("2026-11-02T12:00:00Z", NOW)).toBe("Started 8 days ago");
  });

  it("says nothing when no start is stored", () => {
    expect(startedWords(null, NOW)).toBeNull();
    expect(startedWords("not a date", NOW)).toBeNull();
  });
});

describe("runLine", () => {
  it("leads with the count when there is one", () => {
    expect(runLine(run({ progress: { done: 12, total: 54, unit: "keywords" } }), NOW)).toBe("12 of 54 keywords · Started 4 minutes ago");
  });

  it("says the phase when counts don't, and waiting when it hasn't started", () => {
    expect(runLine(run({ phase: "Reading the results" }), NOW)).toBe("Reading the results · Started 4 minutes ago");
    expect(runLine(run({ state: "queued", progress: { done: 0, total: 54, unit: "keywords" } }), NOW)).toBe("Waiting to start · Started 4 minutes ago");
    expect(runLine(run({ startedAt: null }), NOW)).toBe("Under way");
  });

  it("is plain about a run that stopped reporting", () => {
    expect(runLine(run({ state: "stuck", startedAt: "2026-11-02T12:00:00Z", progress: { done: 5, total: 15, unit: "answers" } }), NOW)).toBe("It stopped reporting, so the next check starts fresh · Started 8 days ago");
  });
});

describe("stateWord", () => {
  it("has a word for each state", () => {
    expect([stateWord("running"), stateWord("queued"), stateWord("stuck")]).toEqual(["Running", "Queued", "Didn't finish"]);
  });
});

describe("activitySummary", () => {
  it("counts what is running and what needs a look", () => {
    expect(activitySummary(0, 0)).toBe("Nothing running");
    expect(activitySummary(2, 0)).toBe("2 running");
    expect(activitySummary(1, 1)).toBe("1 running, 1 needs a look");
    expect(activitySummary(0, 2)).toBe("2 need a look");
  });
});
