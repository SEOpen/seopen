import { describe, expect, it } from "vitest";
import { parseNavFolded } from "./sidebar";

describe("parseNavFolded", () => {
  it("reads the saved list of folded groups", () => {
    expect(parseNavFolded('["Rankings","AI"]')).toEqual(["Rankings", "AI"]);
    expect(parseNavFolded("[]")).toEqual([]);
  });

  it("takes anything unreadable as no choice", () => {
    for (const raw of ["", "not json", "{}", '"Rankings"', "null"]) expect(parseNavFolded(raw), raw).toEqual([]);
    expect(parseNavFolded('["Rankings", 3, null, "AI"]')).toEqual(["Rankings", "AI"]);
  });
});
