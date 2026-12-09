import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { GoogleAiView } from "@/modules/google/google-ai";

vi.mock("server-only", () => ({}));

const { GoogleAiTraffic } = await import("./google-ai-traffic");

const html = (view: GoogleAiView) => renderToStaticMarkup(<GoogleAiTraffic view={view} />).replace(/&#x27;/g, "'");

const days = (n: number, impressions: number) => Array.from({ length: n }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, "0")}`, clicks: 0, impressions }));

const ready = (over: Partial<Extract<GoogleAiView, { state: "ready" }>> = {}): GoogleAiView => ({
  state: "ready",
  firstDay: "2026-05-18",
  checkedThrough: "2026-11-28",
  current: { start: "2026-11-01", end: "2026-11-28" },
  previous: { start: "2026-10-04", end: "2026-10-31" },
  totals: { clicks: 12, impressions: 1_400, ctr: 12 / 1_400 },
  previousTotals: { clicks: 6, impressions: 700, ctr: 6 / 700 },
  share: 0.14,
  previousShare: 0.08,
  series: days(28, 50),
  previousSeries: days(28, 25),
  pages: [{ page: "https://fernhill.example/coffee-subscriptions", clicks: 9, impressions: 1_000, ctr: 0.009, prevClicks: 4, prevImpressions: 500, impressionsDelta: 500 }],
  failed: null,
  ...over,
});

describe("Search Console's AI Overview and AI Mode panel", () => {
  it("asks for Search Console when there's none", () => {
    expect(html({ state: "no_search_console" })).toContain('href="/gsc"');
  });

  it("says they come with the next sync before the first read, and why when it failed", () => {
    expect(html({ state: "not_read", failed: null })).toContain("Read with the next Search Console sync, back to May 18, 2026");
    expect(html({ state: "not_read", failed: "Search Console didn't answer." })).toContain("Reading them didn't work: Search Console didn't answer.");
  });

  it("says there were none rather than showing zeros", () => {
    const out = html(ready({ totals: { clicks: 0, impressions: 0, ctr: 0 }, share: 0, pages: [] }));
    expect(out).toContain("No AI Overview or AI Mode impressions from Nov 1, 2026 to Nov 28, 2026.");
    expect(out).not.toContain("Click rate");
  });

  it("shows the figures against the period before, a part of the totals, and the pages", () => {
    const out = html(ready());
    expect(out).toContain("part of the Search Console totals, not added to them");
    expect(out).toContain("1,400");
    expect(out).toContain("14.0%");
    expect(out).toContain("coffee-subscriptions");
    expect(out).toContain("Change");
  });

  it("leaves out the change column with nothing to compare", () => {
    expect(html(ready({ previous: null, previousTotals: null, previousShare: null, previousSeries: null }))).not.toContain(">Change<");
  });

  it("notes a failed newest read above the older figures", () => {
    expect(html(ready({ failed: "Quota reached." }))).toContain("The newest read didn't work (Quota reached.)");
  });
});
