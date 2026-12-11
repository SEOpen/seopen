import { describe, expect, it } from "vitest";
import { noteLeft } from "./metric-help";

describe("noteLeft", () => {
  it("sits under the button when the note fits", () => {
    expect(noteLeft(100, 256, 1200)).toBe(100);
  });

  it("pulls back from the right edge so the whole note shows", () => {
    expect(noteLeft(1100, 256, 1200)).toBe(1200 - 12 - 256);
  });

  it("never passes the left edge, even on a window narrower than the note", () => {
    expect(noteLeft(4, 256, 1200)).toBe(12);
    expect(noteLeft(200, 256, 240)).toBe(12);
  });
});
