import { describe, expect, it } from "vitest";
import { startHref } from "./research-start";

describe("startHref", () => {
  it("passes a link that only fills the box in", () => {
    expect(startHref("/domains?domain=example.com")).toBe("/domains?domain=example.com");
  });

  it("refuses a link that would spend on arrival", () => {
    expect(() => startHref("/domains?domain=example.com&run=1")).toThrow();
    expect(() => startHref("/keywords?run=1&q=shoes")).toThrow();
  });
});
