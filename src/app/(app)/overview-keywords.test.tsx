import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { RankDashboardData } from "@/modules/rank/dashboard";
import type { PanelKeywords } from "./dashboard-panel";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));

const { KeywordsBoard } = await import("./overview-keywords");

const check = (date: string, over: Partial<RankDashboardData["latest"]> = {}): RankDashboardData["latest"] => ({
  date,
  visibility: 0.12,
  visibilityNotConfirmed: 0,
  top3: 2,
  top3NotConfirmed: 0,
  top10: 5,
  top10NotConfirmed: 0,
  avgPosition: 14.2,
  rankingNotConfirmed: 0,
  avgPositionConfirmed: 14.2,
  ...over,
});

const data = (over: Partial<RankDashboardData> = {}): RankDashboardData => ({
  keywords: 20,
  ranking: 12,
  latest: check("2026-03-10"),
  previous: check("2026-03-03", { visibility: 0.1, top3: 1, top10: 4, avgPosition: 16 }),
  series: [
    { date: "2026-03-03", visibility: 0.1, avgPosition: 16 },
    { date: "2026-03-10", visibility: 0.12, avgPosition: 14.2 },
  ],
  enabled: true,
  pageOneGainsNotConfirmed: 0,
  ...over,
});

const queries: PanelKeywords = { source: "gsc", title: "Top queries", href: "/gsc/queries", window: "28d", total: 1, rows: [{ key: "oat milk", keyword: "oat milk", href: "/gsc/query?q=oat%20milk", position: 6, previous: null, status: null, delta: null, clicks: 3, ctr: 0.1, url: "/oat" }] };

const draw = (props: Partial<Parameters<typeof KeywordsBoard>[0]> = {}) => renderToStaticMarkup(<KeywordsBoard rank={data()} waiting={null} included keywords={null} {...props} />);

describe("KeywordsBoard", () => {
  it("shows the four figures and the way to Rankings", () => {
    const html = draw();
    for (const label of ["Visibility", "Top 3", "On page one", "Tracked position"]) expect(html).toContain(label);
    // The digits and the word between them are set in separate spans.
    expect(html).toMatch(/>5<\/span><span[^>]*> of <\/span><span[^>]*>20</);
    expect(html).toContain("across 12 that rank");
    expect(html).toContain("Open Rankings");
  });

  it("says how to start when nothing is tracked, and still lists Search Console's queries", () => {
    const html = draw({ rank: null, keywords: queries });
    expect(html).toContain("No keywords tracked yet");
    expect(html).toContain("Track keywords");
    expect(html).toContain("Top queries");
    expect(html).toContain("oat milk");
  });

  it("says what a set-up tracker is waiting for", () => {
    const html = draw({ rank: null, waiting: "8 keywords tracked, waiting for the first check" });
    expect(html).toContain("Waiting for the first check");
    expect(html).toContain("8 keywords tracked");
    expect(html).not.toContain("No keywords tracked yet");
  });

  it("doesn't call a tracker with old positions a first check", () => {
    const tracked: PanelKeywords = { source: "rank", title: "Keywords", href: "/rank", window: "7d", total: 1, rows: [{ key: "1", keyword: "oat milk", href: "/rank/1", position: 5, previous: null, status: null, delta: null, clicks: null, ctr: null, url: "/oat" }] };
    const html = draw({ rank: null, waiting: "1 keyword tracked, waiting for the first check", keywords: tracked });
    expect(html).toContain("No check in the last 30 days");
    expect(html).not.toContain("Waiting for the first check");
  });

  it("offers no setup the plan would refuse", () => {
    const html = draw({ rank: null, included: false });
    expect(html).not.toContain("Track keywords");
    expect(html).not.toContain("No keywords tracked yet");
  });

  it("says when the daily check is off", () => {
    expect(draw({ rank: data({ enabled: false }) })).toContain("The daily check is turned off");
    expect(draw()).not.toContain("The daily check is turned off");
  });
});
