import { describe, expect, it } from "vitest";
import { STALE_POSTING_MS } from "@/lib/check-failure";
import { isGivenUp, readAiRuns } from "./ai/activity";
import { GIVE_UP_MS, STALE_QUEUED_MS } from "./ai/run";
import { readCrawl } from "./audit/activity";
import { STALE_AFTER_MS } from "./audit/crawl";
import { readSync } from "./google/activity";
import { readLocalChecks } from "./local/activity";
import { readRankRuns } from "./rank/activity";

const NOW = new Date("2026-11-10T12:10:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const MIN = 60_000;

/** A row with only the columns a reader looks at; the readers take the table's row type. */
const row = <T,>(fields: object) => fields as T;

describe("readRankRuns", () => {
  type Run = Parameters<typeof readRankRuns>[0][number];
  const rank = (over: object) => row<Run>({ status: "pending", kind: "manual", tasksTotal: 54, tasksDone: 12, createdAt: new Date(Date.now() - 4 * MIN), finishedAt: null, ...over });

  it("reads a check that is collecting results, with its count", () => {
    const [r] = readRankRuns([rank({})]);
    expect(r).toMatchObject({ id: "rank", label: "Rank check", href: "/rank", state: "running", progress: { done: 12, total: 54, unit: "keywords" } });
  });

  it("says a check still posting is waiting, and names a scheduled one", () => {
    expect(readRankRuns([rank({ status: "posting", kind: "daily" })])[0]).toMatchObject({ state: "queued", label: "Scheduled rank check" });
    expect(readRankRuns([rank({ status: "posting" })])[0].progress).toBeUndefined();
  });

  it("drops a check stuck posting past the hour, as the Rankings page does", () => {
    expect(readRankRuns([rank({ status: "posting", createdAt: new Date(Date.now() - STALE_POSTING_MS - MIN) })])).toEqual([]);
  });

  it("is empty when nothing is in flight, and times the finished checks", () => {
    const done = rank({ status: "done", createdAt: new Date("2026-11-09T06:00:00Z"), finishedAt: new Date("2026-11-09T06:05:00Z") });
    expect(readRankRuns([done])).toEqual([]);
    expect(readRankRuns([rank({}), done, rank({ status: "failed", finishedAt: new Date() })])[0].past).toEqual([5 * MIN]);
  });
});

describe("readAiRuns", () => {
  type Run = Parameters<typeof readAiRuns>[0][number];
  const ai = (over: object) => row<Run>({ status: "running", tasksTotal: 15, tasksDone: 5, startedAt: ago(3 * MIN), finishedAt: null, ...over });

  it("reads a run in progress with its answers", () => {
    expect(readAiRuns([ai({})], NOW)[0]).toMatchObject({ id: "ai", state: "running", progress: { done: 5, total: 15, unit: "answers" }, href: "/ai" });
    expect(readAiRuns([ai({ status: "queued", tasksTotal: 0, tasksDone: 0 })], NOW)[0]).toMatchObject({ state: "queued" });
  });

  it("calls a run the poller would give up on stuck, never running", () => {
    expect(readAiRuns([ai({ startedAt: ago(GIVE_UP_MS + MIN) })], NOW)[0].state).toBe("stuck");
    expect(readAiRuns([ai({ status: "queued", startedAt: ago(STALE_QUEUED_MS + MIN) })], NOW)[0].state).toBe("stuck");
    expect(isGivenUp(ai({ status: "queued", startedAt: ago(STALE_QUEUED_MS - MIN) }), NOW)).toBe(false);
    expect(isGivenUp(ai({ startedAt: ago(GIVE_UP_MS - MIN) }), NOW)).toBe(false);
  });

  it("is empty with no run in flight", () => {
    expect(readAiRuns([ai({ status: "done", finishedAt: NOW }), ai({ status: "failed" })], NOW)).toEqual([]);
  });
});

describe("readCrawl", () => {
  type Crawl = NonNullable<Parameters<typeof readCrawl>[0]>;
  const crawl = (over: object) => row<Crawl>({ status: "crawling", maxPages: 500, pagesCrawled: 31, createdAt: ago(6 * MIN), startedAt: ago(5 * MIN), finishedAt: null, ...over });

  it("counts pages against the crawl's limit, as a ceiling", () => {
    expect(readCrawl(crawl({}), [], NOW)[0]).toMatchObject({ id: "audit", state: "running", progress: { done: 31, total: 500, unit: "pages", upTo: true } });
  });

  it("says what it is doing when the count has stopped moving", () => {
    expect(readCrawl(crawl({ status: "importing" }), [], NOW)[0]).toMatchObject({ state: "running", phase: "Crawl finished, reading the results" });
    expect(readCrawl(crawl({ status: "queued", startedAt: null }), [], NOW)[0]).toMatchObject({ state: "queued", startedAt: ago(6 * MIN).toISOString() });
  });

  it("calls a crawl past the poller's limit stuck", () => {
    expect(readCrawl(crawl({ startedAt: ago(STALE_AFTER_MS + MIN) }), [], NOW)[0].state).toBe("stuck");
  });

  it("times the finished crawls and is empty with none in flight", () => {
    const done = [{ createdAt: ago(100 * MIN), startedAt: ago(90 * MIN), finishedAt: ago(78 * MIN) }];
    expect(readCrawl(crawl({}), done, NOW)[0].past).toEqual([12 * MIN]);
    expect(readCrawl(null, done, NOW)).toEqual([]);
  });
});

describe("readLocalChecks", () => {
  type Check = Parameters<typeof readLocalChecks>[1][number];
  const check = (over: object) => row<Check>({ businessId: 7, status: "pending", tasksTotal: 150, tasksDone: 40, tasksFailed: 2, createdAt: ago(2 * MIN), finishedAt: null, ...over });
  const businesses = [{ id: 7, title: "Fernhill Roasters" }, { id: 9, title: "Fernhill Cafe" }];

  it("reads one check per business, counting the points that answered or failed", () => {
    const runs = readLocalChecks(businesses, [check({})], NOW);
    expect(runs).toHaveLength(1);
    expect(runs[0]).toMatchObject({ id: "local:7", label: "Local SEO check: Fernhill Roasters", href: "/local/7", state: "running", progress: { done: 42, total: 150, unit: "points" } });
  });

  it("drops a check stuck posting past the hour", () => {
    expect(readLocalChecks(businesses, [check({ status: "posting", createdAt: ago(STALE_POSTING_MS + MIN) })], NOW)).toEqual([]);
    expect(readLocalChecks(businesses, [check({ status: "posting" })], NOW)[0].state).toBe("queued");
  });
});

describe("readSync", () => {
  it("reads a queued or running sync, and nothing for one at rest", () => {
    expect(readSync("sync:gsc", "Search Console sync", "/gsc", { status: "queued", lastRunAt: ago(24 * 60 * MIN), backfillDone: false })[0]).toMatchObject({ state: "queued", startedAt: null });
    expect(readSync("sync:gsc", "Search Console sync", "/gsc", { status: "running", lastRunAt: ago(MIN), backfillDone: false })[0]).toMatchObject({ state: "running", phase: "Loading history, oldest first", slow: true });
    for (const status of ["ok", "idle", "error", "quota", "reauth"]) expect(readSync("sync:gsc", "x", "/gsc", { status, lastRunAt: null, backfillDone: true })).toEqual([]);
    expect(readSync("sync:gsc", "x", "/gsc", null)).toEqual([]);
  });
});
