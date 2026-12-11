import { describe, expect, it } from "vitest";
import { APPLY_LABEL, FIX_TABS, STATUS_WORD, fixesFigures, fixesSentence, tabFigures, tabSentence } from "./brief";

const counts = (over: Partial<Record<"open" | "applied" | "live" | "measured" | "resolved" | "dismissed", number>> = {}) => ({ open: 0, applied: 0, live: 0, measured: 0, resolved: 0, dismissed: 0, ...over });

describe("fixesSentence", () => {
  it("leads with a measured result", () => {
    expect(fixesSentence("x.com", counts({ open: 3 }), 2, "Fixed 2 titles on Nov 18. Clicks up 18% in 14 days.")).toBe("Fixed 2 titles on Nov 18. Clicks up 18% in 14 days.");
  });

  it("counts what's to do, and what the code can settle", () => {
    expect(fixesSentence("x.com", counts({ open: 1 }), 1, null)).toBe("1 thing is worth fixing on x.com. It can be changed in the code.");
    expect(fixesSentence("x.com", counts({ open: 5, applied: 1 }), 3, null)).toBe("5 things are worth fixing on x.com. 3 can be changed in the code. 1 change is being checked.");
    expect(fixesSentence("x.com", counts({ open: 2 }), 0, null)).toBe("2 things are worth fixing on x.com.");
  });

  it("says when pairs of similar pages make the count smaller than the audit's", () => {
    expect(fixesSentence("x.com", counts({ open: 2 }), 2, null, 2)).toBe("2 things are worth fixing on x.com. All of them can be changed in the code. 2 pairs of similar pages count as one fix each.");
    expect(fixesSentence("x.com", counts({ open: 3 }), 0, null, 1)).toBe("3 things are worth fixing on x.com. A pair of similar pages counts as one fix.");
    // A measured result leads instead, and with nothing open there's no count to explain.
    expect(fixesSentence("x.com", counts({ open: 2 }), 0, "Fixed 2 titles on Nov 18.", 2)).toBe("Fixed 2 titles on Nov 18.");
    expect(fixesSentence("x.com", counts({ live: 1 }), 0, null, 1)).toBe("Nothing new to fix on x.com, and 1 change is being checked.");
  });

  it("gives a calm answer when there's nothing to do", () => {
    expect(fixesSentence("x.com", counts({ live: 2 }), 0, null)).toBe("Nothing new to fix on x.com, and 2 changes are being checked.");
    expect(fixesSentence("x.com", counts({ measured: 2 }), 0, null)).toBe("Nothing to fix on x.com right now.");
    expect(fixesSentence("x.com", counts(), 0, null)).toContain("site audit");
  });
});

describe("the Fixes page's states", () => {
  it("names each figure as its tab, and counts the same fixes", () => {
    const c = counts({ open: 4, applied: 1, live: 2, measured: 3, resolved: 5, dismissed: 6 });
    const figures = fixesFigures(c, 2);
    for (const f of figures) {
      const tab = FIX_TABS.find((t) => t.label === f.label);
      expect(tab, f.label).toBeDefined();
      expect(f.value).toBe(String(tab!.statuses.reduce((n, s) => n + c[s], 0)));
    }
    expect(figures.map((f) => f.label)).toEqual(["To fix", "Being checked", "Done"]);
    expect(figures[2]).toMatchObject({ value: "8", href: "/fixes/done" });
  });

  it("gives every tab its own page, and no query to carry", () => {
    expect(FIX_TABS.map((t) => t.href)).toEqual(["/fixes", "/fixes/checking", "/fixes/done", "/fixes/dismissed"]);
  });

  it("names a tab's figures with the words its rows' chips use", () => {
    const c = counts({ applied: 1, live: 2, measured: 3, resolved: 5 });
    expect(tabFigures("checking", c).map((f) => [f.label, f.value])).toEqual([[STATUS_WORD.applied.label, "1"], [STATUS_WORD.live.label, "2"]]);
    expect(tabFigures("done", c).map((f) => [f.label, f.value])).toEqual([["Measured", "3"], ["Went away", "5"]]);
  });

  it("opens each tab with a plain count, and Done with the newest result", () => {
    expect(tabSentence("checking", counts({ applied: 1, live: 2 }), null)).toBe("1 change is waiting to show on the live page, and 2 are live and being measured.");
    expect(tabSentence("checking", counts({ live: 1 }), null)).toBe("1 change is live and being measured.");
    expect(tabSentence("checking", counts(), null)).toBe("No change is being checked right now.");
    expect(tabSentence("done", counts({ measured: 2 }), "Fixed 2 titles on Nov 18.")).toBe("Fixed 2 titles on Nov 18.");
    expect(tabSentence("done", counts({ measured: 2, resolved: 1 }), null)).toBe("2 measured at 28 days, and 1 no longer found by a later crawl or sync.");
    expect(tabSentence("done", counts(), null)).toBe("No fix is finished yet.");
    expect(tabSentence("dismissed", counts({ dismissed: 1 }), null)).toBe("1 fix is dismissed.");
  });

  it("doesn't call marking a change done, since it moves the fix to Being checked", () => {
    expect(APPLY_LABEL).not.toMatch(/done/i);
    expect(FIX_TABS.find((t) => t.statuses.includes("applied"))?.label).toBe("Being checked");
  });
});
