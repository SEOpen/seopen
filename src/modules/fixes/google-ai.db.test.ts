import { describe, expect, it, vi } from "vitest";
import { testDb } from "@/db/test-db";

/**
 * Against seopen_test: Search Console's AI Overview and AI Mode figures beside a fix's result, over
 * the result's own before and after days, and only when they cover all of those days.
 */

vi.mock("server-only", () => ({}));

const ready = await testDb();

const { db } = await import("@/db");
const s = await import("@/db/schema");
const { googleAiFigures, googleAiSentence } = await import("./google-ai");
const { resultView } = await import("./queries");
type FixResult = import("@/db/schema").FixResult;

const metrics = { clicks: 0, impressions: 0, position: null };

/** A checkpoint of `days`, for a fix that went live on `live` (YYYY-MM-DD). */
function checkpoint(days: number, live: string): FixResult {
  const d = (n: number) => new Date(Date.parse(`${live}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
  return { days, before: { from: d(-days), to: d(-1), ...metrics }, after: { from: d(1), to: d(days), ...metrics }, site: { before: metrics, after: metrics }, computedAt: "2026-12-09T00:00:00Z" };
}

const results = (live: string, ...days: number[]) => Object.fromEntries(days.map((n) => [String(n), checkpoint(n, live)]));

async function seed(checkedThrough: string | null) {
  const [ws] = await db.insert(s.workspaces).values({ name: `fix-ai-${Date.now()}-${Math.random()}`, plan: "internal" }).returning();
  const [project] = await db.insert(s.projects).values({ workspaceId: ws.id, name: "Fernhill", domain: "fernhill.example", gscProperty: "sc-domain:fernhill.example" }).returning();
  const scope = { workspaceId: ws.id, projectId: project.id };
  if (checkedThrough) await db.insert(s.googleSyncState).values({ ...scope, source: "gsc_ai", property: "sc-domain:fernhill.example", status: "ok", latestDate: checkedThrough, backfillDone: true });
  return scope;
}

const aiRow = (date: string, impressions: number, clicks = 0) => ({ date, impressions, clicks, ctr: impressions ? clicks / impressions : 0 });

describe.skipIf(!ready)("a fix's AI Overview and AI Mode figures", () => {
  it("sum the page's AI figures over each checkpoint's days, however Search Console spells the page", async () => {
    const scope = await seed("2026-11-30");
    // Live on Nov 8: the 7-day before is Nov 1 to 7, after Nov 9 to 15.
    await db.insert(s.gscAiPages).values([
      { ...scope, page: "https://fernhill.example/beans", ...aiRow("2026-11-02", 40, 1) },
      { ...scope, page: "https://www.fernhill.example/beans/", ...aiRow("2026-11-03", 10) },
      { ...scope, page: "https://fernhill.example/beans", ...aiRow("2026-11-08", 999, 99) }, // the go-live day counts on neither side
      { ...scope, page: "https://fernhill.example/beans", ...aiRow("2026-11-10", 120, 3) },
      { ...scope, page: "https://fernhill.example/other", ...aiRow("2026-11-10", 500, 5) },
    ]);
    const fix = { id: 1, code: "missing-title", url: "https://fernhill.example/beans", results: results("2026-11-08", 7, 14, 28) };
    const out = (await googleAiFigures(scope, [fix])).get(1)!;
    expect(out["7"]).toEqual({ before: { clicks: 1, impressions: 50 }, after: { clicks: 3, impressions: 120 }, over: "page" });
    expect(out["14"].after).toEqual({ clicks: 3, impressions: 120 });
    // The 28 days after run to Dec 6, past the last day read (Nov 30): not a day with none.
    expect(out["28"]).toBeUndefined();
  });

  it("leave out a checkpoint that starts before Google had them, and say nothing before the first read", async () => {
    const scope = await seed("2026-11-30");
    // Live on May 21: the 7-day before starts May 14, before Google's first day (May 18).
    const early = { id: 2, code: "missing-title", url: "https://fernhill.example/a", results: results("2026-05-21", 7) };
    expect((await googleAiFigures(scope, [early])).size).toBe(0);
    const unread = await seed(null);
    expect((await googleAiFigures(unread, [{ ...early, results: results("2026-11-08", 7) }])).size).toBe(0);
  });

  it("read the whole site's for a site-wide fix", async () => {
    const scope = await seed("2026-11-30");
    await db.insert(s.gscAiDaily).values([{ ...scope, ...aiRow("2026-11-05", 300, 6) }, { ...scope, ...aiRow("2026-11-12", 450, 9) }]);
    const fix = { id: 3, code: "no-sitemap", url: "https://fernhill.example/", results: results("2026-11-08", 7) };
    expect((await googleAiFigures(scope, [fix])).get(3)!["7"]).toEqual({ before: { clicks: 6, impressions: 300 }, after: { clicks: 9, impressions: 450 }, over: "site" });
  });

  it("go beside the checkpoint in get_fix's results, with what they count", async () => {
    const scope = await seed("2026-11-30");
    await db.insert(s.gscAiPages).values({ ...scope, page: "https://fernhill.example/beans", ...aiRow("2026-11-10", 120, 3) });
    const fix = { id: 4, code: "missing-title", url: "https://fernhill.example/beans", results: results("2026-11-08", 7) };
    const view = resultView(fix, undefined, "plausible", (await googleAiFigures(scope, [fix])).get(4));
    expect(view[0]).toMatchObject({ days: 7, google_ai: { before: { impressions: 0 }, after: { impressions: 120, clicks: 3 }, over: "page", counts: expect.stringContaining("not added to them") } });
  });
});

describe("the AI figures sentence", () => {
  const r = { days: 14 };
  it("gives the numbers only, with no claim about the fix", () => {
    expect(googleAiSentence(r, { before: { impressions: 120, clicks: 2 }, after: { impressions: 1_340, clicks: 1 }, over: "page" })).toBe(
      "14 days before and after: Google's AI Overviews and AI Mode showed it 120 times, then 1,340, with 2 clicks, then 1.",
    );
    expect(googleAiSentence(r, { before: { impressions: 1, clicks: 0 }, after: { impressions: 3, clicks: 0 }, over: "site" })).toBe(
      "14 days before and after: Google's AI Overviews and AI Mode showed the site 1 time, then 3, with 0 clicks, then 0.",
    );
  });

  it("says nothing when they showed it on neither side", () => {
    expect(googleAiSentence(r, { before: { impressions: 0, clicks: 0 }, after: { impressions: 0, clicks: 0 }, over: "page" })).toBeNull();
  });
});
