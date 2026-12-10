import { describe, expect, it } from "vitest";
import { MOVED_ROUTES } from "./moved-routes";

describe("MOVED_ROUTES", () => {
  it("never sends an address to itself or to another address that moved", () => {
    const sources = new Set(MOVED_ROUTES.map((r) => r.source));
    for (const r of MOVED_ROUTES) {
      expect(r.destination, r.source).not.toBe(r.source);
      expect(sources.has(r.destination), r.source).toBe(false);
    }
  });

  it("lists each old address once", () => {
    expect(new Set(MOVED_ROUTES.map((r) => r.source)).size).toBe(MOVED_ROUTES.length);
  });

  it("carries whatever followed the old address, when it takes any", () => {
    for (const r of MOVED_ROUTES) expect(r.destination.includes(":path*"), r.source).toBe(r.source.includes(":path*"));
  });

  it("never adds a query of its own, because run spends", () => {
    for (const r of MOVED_ROUTES) expect(r.destination).not.toContain("?");
  });
});
