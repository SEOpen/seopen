import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({ db: {} }));
vi.mock("./actions", () => ({}));

const { businessTabs, queryId, resultsHref } = await import("./business-page");

describe("a business's tabs", () => {
  it("are addresses under the business, Results first, and none carries a query", () => {
    const tabs = businessTabs(7);
    expect(tabs.map((t) => t.href)).toEqual(["/local/7", "/local/7/keywords", "/local/7/history", "/local/7/settings"]);
    // A tab with its own query would replace the page's, and `?k=` and `?check=` would stop travelling. None may spend on arrival.
    for (const t of tabs) expect(t.href).not.toContain("?");
  });
  it("leaves the map's image route alone", () => {
    expect(businessTabs(7).map((t) => t.href)).not.toContain("/local/7/map");
  });
});

describe("resultsHref", () => {
  it("keeps the keyword and the check the map reads", () => {
    expect(resultsHref(7, { k: 3, check: 12 })).toBe("/local/7?k=3&check=12");
    expect(resultsHref(7, { k: 3 })).toBe("/local/7?k=3");
    expect(resultsHref(7, { check: null })).toBe("/local/7");
  });
});

describe("queryId", () => {
  it("reads one id and nothing else", () => {
    expect(queryId("12")).toBe(12);
    expect(queryId(["1", "2"])).toBeNaN();
    expect(queryId(undefined)).toBeNaN();
  });
});
