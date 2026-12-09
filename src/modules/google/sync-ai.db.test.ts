import { and, eq, sql } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { testDb } from "@/db/test-db";

/**
 * Against seopen_test: Search Console's AI Overview and AI Mode figures, read by the sync from the
 * generated fixtures. The first run backfills from Google's first day of them, later runs read the
 * recent days, and a failure never fails the main import.
 */

vi.mock("server-only", () => ({}));

const ready = await testDb();

const { db } = await import("@/db");
const s = await import("@/db/schema");
const { resetGoogleData, syncGsc } = await import("./sync");
const { fixtureApis } = await import("./fixtures");
const { googleAiView, aiDataRange, aiPeriods } = await import("./google-ai");
const { GSC_AI_FIRST_DAY, GSC_AI_SOURCE } = await import("./types");
type Apis = typeof fixtureApis;
type Req = Parameters<Apis["gsc"]["query"]>[1];

const SITE = "sc-domain:alphanote.example";

async function project(name: string) {
  const [ws] = await db.insert(s.workspaces).values({ name: `${name}-${Date.now()}`, plan: "internal" }).returning();
  const [p] = await db.insert(s.projects).values({ workspaceId: ws.id, name, domain: "alphanote.example", gscProperty: SITE }).returning();
  return { workspaceId: ws.id, projectId: p.id };
}

/** The fixtures, with every request recorded and AI requests answered by `ai` when given. */
function recording(ai?: (req: Req) => Promise<never>) {
  const requests: Req[] = [];
  const api: Apis = {
    ...fixtureApis,
    gsc: {
      ...fixtureApis.gsc,
      query: async (site, req) => {
        requests.push(req);
        if (req.scope && ai) return ai(req);
        return fixtureApis.gsc.query(site, req);
      },
    },
  };
  return { api, requests, ai: () => requests.filter((r) => r.scope === "generativeAi") };
}

const state = async (scope: { workspaceId: number; projectId: number }, source: string) =>
  (await db.select().from(s.googleSyncState).where(and(eq(s.googleSyncState.projectId, scope.projectId), eq(s.googleSyncState.source, source))))[0];

describe.skipIf(!ready)("the Search Console sync's AI figures", () => {
  it("backfills from Google's first day of them, a part of the totals on every day", async () => {
    const scope = await project("ai-backfill");
    const rec = recording();
    await syncGsc(scope, rec.api);

    const ai = await state(scope, GSC_AI_SOURCE);
    expect(ai).toMatchObject({ status: "ok", backfillDone: true, backfillCursor: null, property: SITE });
    // Every AI request asked from the first day on, and none before it.
    expect(rec.ai().length).toBeGreaterThan(0);
    expect(rec.ai().every((r) => r.startDate >= GSC_AI_FIRST_DAY)).toBe(true);
    expect(rec.ai()[0].startDate).toBe(GSC_AI_FIRST_DAY);
    expect(rec.ai().at(-1)!.endDate).toBe(ai.latestDate);

    const [days] = await db
      .select({ first: sql<string>`min(${s.gscAiDaily.date})::text`, last: sql<string>`max(${s.gscAiDaily.date})::text`, n: sql<number>`count(*)::int` })
      .from(s.gscAiDaily)
      .where(eq(s.gscAiDaily.projectId, scope.projectId));
    expect(days.first >= GSC_AI_FIRST_DAY).toBe(true);
    expect(days.last).toBe(ai.latestDate);
    expect(days.n).toBeGreaterThan(150);
    const [pages] = await db.select({ n: sql<number>`count(*)::int` }).from(s.gscAiPages).where(eq(s.gscAiPages.projectId, scope.projectId));
    expect(pages.n).toBeGreaterThan(days.n);

    // On the days the main import has, the AI impressions are a part of the day's total.
    const over = await db.execute<{ date: string }>(sql`
      select a.date from gsc_ai_daily a join gsc_daily d on d.project_id = a.project_id and d.date = a.date
      where a.project_id = ${scope.projectId} and a.impressions > d.impressions`);
    expect([...over]).toEqual([]);
    // And the main import has some of those days to check against.
    const [shared] = await db.execute<{ n: number }>(sql`
      select count(*)::int as n from gsc_ai_daily a join gsc_daily d on d.project_id = a.project_id and d.date = a.date where a.project_id = ${scope.projectId}`);
    expect(shared.n).toBeGreaterThan(0);
  });

  it("reads only the recent days once the backfill is done", async () => {
    const scope = await project("ai-recent");
    await syncGsc(scope, recording().api);
    const before = await state(scope, GSC_AI_SOURCE);
    const rec = recording();
    await syncGsc(scope, rec.api);
    // One 5-day window: a totals request and a pages request.
    expect(rec.ai()).toHaveLength(2);
    const latest = before.latestDate!;
    expect(rec.ai()[0].endDate).toBe(latest);
    expect(Date.parse(latest) - Date.parse(rec.ai()[0].startDate)).toBe(4 * 86_400_000);
  });

  it("records a failure on its own row and leaves the main import's result standing", async () => {
    const scope = await project("ai-fails");
    const rec = recording(async () => {
      throw new Error("Request contains an invalid argument.");
    });
    await expect(syncGsc(scope, rec.api)).resolves.toMatchObject({ more: true });
    expect(await state(scope, "gsc")).toMatchObject({ status: "ok", lastError: null });
    const ai = await state(scope, GSC_AI_SOURCE);
    expect(ai).toMatchObject({ status: "error", lastError: "Request contains an invalid argument.", backfillDone: false });
    expect(ai.message).toBeTruthy();

    // The page says the read failed instead of showing zeros.
    expect(await googleAiView(scope)).toMatchObject({ state: "not_read", failed: ai.message });

    // The next run carries on and fills them in.
    await syncGsc(scope, recording().api);
    expect(await state(scope, GSC_AI_SOURCE)).toMatchObject({ status: "ok", backfillDone: true });
    expect((await googleAiView(scope)).state).toBe("ready");
  });

  it("goes when the project's Search Console data is reset", async () => {
    const scope = await project("ai-reset");
    await syncGsc(scope, recording().api);
    await resetGoogleData(scope, "gsc");
    expect(await state(scope, GSC_AI_SOURCE)).toBeUndefined();
    for (const t of [s.gscAiDaily, s.gscAiPages]) {
      const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(t).where(eq(t.projectId, scope.projectId));
      expect(r.n).toBe(0);
    }
  });

  it("shows the period's figures, their share of all impressions and the pages", async () => {
    const scope = await project("ai-view");
    await syncGsc(scope, recording().api);
    const view = await googleAiView(scope, { days: 28 });
    if (view.state !== "ready") throw new Error(`expected figures, got ${view.state}`);
    expect(view.series).toHaveLength(28);
    expect(view.totals.impressions).toBe(view.series.reduce((n, d) => n + d.impressions, 0));
    expect(view.share).toBeGreaterThan(0);
    expect(view.share).toBeLessThan(1);
    expect(view.pages.length).toBeGreaterThan(0);
    expect(view.pages[0].impressions).toBeGreaterThanOrEqual(view.pages.at(-1)!.impressions);
    expect(view.previous).not.toBeNull();
    // A year back would reach before Google's first day of them, so nothing is compared.
    expect(await googleAiView(scope, { days: 28, compare: "yoy" })).toMatchObject({ state: "ready", previous: null, previousTotals: null });
  });
});

describe("AI figure periods", () => {
  it("cover Google's days only, up to the last day read", () => {
    expect(aiDataRange({ first: "2025-08-01", last: "2026-12-05" }, "2026-12-04")).toEqual({ first: GSC_AI_FIRST_DAY, last: "2026-12-04" });
    expect(aiDataRange({ first: "2026-09-01", last: "2026-12-05" }, "2026-12-06")).toEqual({ first: "2026-09-01", last: "2026-12-05" });
    expect(aiDataRange({ first: "2026-09-01", last: "2026-12-05" }, null)).toBeNull();
    expect(aiDataRange(null, "2026-12-05")).toBeNull();
  });

  it("compare only with a period wholly inside them", () => {
    const range = { first: GSC_AI_FIRST_DAY, last: "2026-12-05" };
    expect(aiPeriods(range, 28)).toEqual({ current: { start: "2026-11-08", end: "2026-12-05" }, previous: { start: "2026-10-11", end: "2026-11-07" } });
    // 180 days back starts in June; the 180 before reach into 2025, before Google had them.
    expect(aiPeriods(range, 180).previous).toBeNull();
    expect(aiPeriods(range, 365).current.start).toBe(GSC_AI_FIRST_DAY);
  });
});
