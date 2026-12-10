import { describe, expect, it } from "vitest";
import { parseNavOpen } from "./sidebar";

describe("parseNavOpen", () => {
  it("reads the saved list of open groups", () => {
    expect(parseNavOpen('["Rankings","AI"]')).toEqual(["Rankings", "AI"]);
    expect(parseNavOpen("[]")).toEqual([]);
  });

  it("takes anything unreadable as no choice", () => {
    for (const raw of ["", "not json", "{}", '"Rankings"', "null"]) expect(parseNavOpen(raw), raw).toEqual([]);
    expect(parseNavOpen('["Rankings", 3, null, "AI"]')).toEqual(["Rankings", "AI"]);
  });
});
