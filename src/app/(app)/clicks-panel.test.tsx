import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { addDays } from "@/modules/google/windowing";
import { ClicksPanel } from "./clicks-panel";

const history = (perDay: (i: number) => number, n = 28) => ({ days: Array.from({ length: n }, (_, i) => ({ date: addDays("2026-10-27", i - (n - 1)), clicks: perDay(i) })) });

describe("ClicksPanel", () => {
  it("sets the total's digits at the data size and its word in sans", () => {
    const html = renderToStaticMarkup(<ClicksPanel history={history((i) => (i < 25 ? 1 : 0))} />);
    expect(html).toContain('<span class="digits">25</span>');
    expect(html).toContain('<span class="font-sans"> clicks</span>');
  });

  it("draws impressions beside clicks on a right axis, in place of the period before", () => {
    const days = history((i) => i % 3, 56).days.map((d, i) => ({ ...d, impressions: 40 + i }));
    const html = renderToStaticMarkup(<ClicksPanel history={{ days }} />);
    expect(html).toContain("Impressions (right axis)");
    expect(html).not.toContain("Previous 28 days");
    // 40 + i over the last 28 of 56 days, said in full above the chart.
    expect(html).toContain('<span class="digits">2,282</span>');
    expect(html).toContain('<span class="font-sans"> impressions</span>');
  });

  it("keeps the period before when the history has no impressions", () => {
    const html = renderToStaticMarkup(<ClicksPanel history={history((i) => i % 3, 56)} />);
    expect(html).toContain("Previous 28 days");
    expect(html).not.toContain("Impressions");
  });

  it("still says a count is too small to chart", () => {
    expect(renderToStaticMarkup(<ClicksPanel history={history((i) => (i === 3 || i === 9 ? 1 : 0))} />)).toContain("too few to chart");
  });

  it("draws the chart for a count too small to chart when impressions have a line to show", () => {
    const days = history((i) => (i === 3 || i === 9 ? 1 : 0)).days.map((d, i) => ({ ...d, impressions: 30 + (i % 5) * 4 }));
    const html = renderToStaticMarkup(<ClicksPanel history={{ days }} />);
    expect(html).not.toContain("too few to chart");
    expect(html).toContain("Impressions (right axis)");
  });

  it("gets one click right", () => {
    expect(renderToStaticMarkup(<ClicksPanel history={history((i) => (i === 0 ? 1 : 0))} />)).toContain("> click</span>");
  });
});
