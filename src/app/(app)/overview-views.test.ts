import { describe, expect, it } from "vitest";
import { parseView, viewTabs } from "./overview-views";

describe("parseView", () => {
  it("reads a known view", () => {
    expect(parseView("keywords")).toBe("keywords");
    expect(parseView(["keywords", "overview"])).toBe("keywords");
  });

  it("falls back to the board", () => {
    expect(parseView(undefined)).toBe("overview");
    expect(parseView("nonsense")).toBe("overview");
  });
});

describe("viewTabs", () => {
  it("keeps the board at the project's own address", () => {
    expect(viewTabs(7)).toEqual([
      { href: "/projects/7", label: "Overview" },
      { href: "/projects/7?view=keywords", label: "Keywords" },
    ]);
  });
});
