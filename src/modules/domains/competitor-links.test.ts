import { describe, expect, it } from "vitest";
import { competitorLinks, competitorsSentence } from "./competitor-links";

describe("competitorLinks", () => {
  it("points each tool at the competitor, with the project's own domain where a tool compares two", () => {
    expect(competitorLinks("fernhill.example", "a-rival.example")).toEqual({
      research: "/domains?q=a-rival.example",
      keywordGap: "/domains/gap?q=fernhill.example&vs=a-rival.example",
      linkGap: "/backlinks/gap?q=fernhill.example&vs=a-rival.example",
    });
  });

  it("never asks a page to spend", () => {
    for (const href of Object.values(competitorLinks("fernhill.example", "a-rival.example"))) expect(href).not.toContain("run=");
  });
});

describe("competitorsSentence", () => {
  it("says what to do when the list is empty", () => {
    expect(competitorsSentence(0, 0)).toBe("No competitors yet. Add the sites you want to be measured against.");
  });

  it("counts the list, and the teardowns when there are any", () => {
    expect(competitorsSentence(1, 0)).toBe("You track one competitor. Rankings, AI answers and the gap tools all compare against this list.");
    expect(competitorsSentence(4, 0)).toBe("You track 4 competitors. Rankings, AI answers and the gap tools all compare against this list.");
    expect(competitorsSentence(4, 1)).toBe("You track 4 competitors, and one has a saved teardown.");
    expect(competitorsSentence(4, 2)).toBe("You track 4 competitors, and 2 have a saved teardown.");
  });
});
