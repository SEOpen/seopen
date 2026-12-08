import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { measureSimilarText, textBlocks } = await import("./similar-text");

/** A made-up site's template: a menu, a closing call to action and a footer, on every page. */
const page = (main: string) => `<!doctype html><html><head><title>Fernhill</title><script>var x = "<p>not text</p>";</script></head><body>
<header><nav><ul><li>Coffee</li><li>Subscriptions</li><li>Wholesale</li><li>Our roastery</li><li>Visit us</li></ul></nav></header>
<main>${main}</main>
<section><h2>Order fresh beans this week</h2><p>Roasted on Monday, shipped on Tuesday, in your cup by Friday. Free delivery on orders over thirty dollars, and you can pause or cancel a subscription at any time.</p></section>
<footer><p>Fernhill Roasters, 12 Mill Street. Open every day from seven until four. Questions about an order? Write to the roastery and a person answers within a day.</p></footer>
</body></html>`;

const prose = (topic: string, n: number) =>
  Array.from({ length: n }, (_, i) => `<p>The ${topic} note ${i}: ${topic} beans grow at altitude ${1200 + i * 37} metres and bring a different finish to each cup we pour for ${topic} drinkers number ${i}.</p>`).join("");

const home = { html: page("<h1>Fernhill Roasters</h1><p>Small batch coffee from a small roastery by the river.</p>"), path: "/" };

describe("textBlocks", () => {
  it("reads blocks of visible text, never scripts", () => {
    const blocks = textBlocks(page("<p>Hello <b>there</b>, friend.</p>"));
    expect(blocks).toContain("hello there , friend");
    expect(blocks.join(" ")).not.toContain("not text");
  });
});

describe("measureSimilarText", () => {
  it("tells apart two pages whose own words differ from the template they share", () => {
    const ethiopia = "<h1>Ethiopian Yirgacheffe</h1><p>Washed at a cooperative station in Gedeo, this lot tastes of jasmine, bergamot and ripe peach. We roast it light so the florals stay bright, and it shines as a pour over at ninety three degrees.</p><p>Farmers here pick only the red cherries, often in five passes over the season, which is slow work that shows up in a clean, tea-like cup with very little bitterness.</p>";
    const colombia = "<h1>Colombian Huila</h1><p>Grown by small families on steep slopes near Pitalito, this coffee brings caramel, red apple and a little cocoa. A medium roast rounds the body out for espresso and milk drinks.</p><p>Harvest runs twice a year in Huila, so we buy fresh crops in spring and autumn and rest the beans for a week before they ship to you.</p>";
    const result = measureSimilarText(page(ethiopia), page(colombia), home, new Date("2026-12-08T12:00:00Z"));
    expect(result).not.toBeNull();
    // Their own text shares almost nothing, and the template is a large part of each page.
    expect(result!.own_shared_pct).toBeLessThan(10);
    expect(result!.sample).toBeNull();
    expect(result!.site_wide_pct).toBeGreaterThan(25);
    expect(result!.reference).toBe("/");
    expect(result!.measured_at).toBe("2026-12-08T12:00:00.000Z");
  });

  it("calls out a real near-duplicate pair, with the wording they share", () => {
    const shared = prose("kenyan", 4);
    const result = measureSimilarText(page(`<h1>Kenyan, light roast</h1>${shared}`), page(`<h1>Kenyan, medium roast</h1>${shared}`), home);
    expect(result!.own_shared_pct).toBeGreaterThan(80);
    expect(result!.sample).toMatch(/kenyan beans grow at altitude/);
  });

  it("says nothing about a page too thin to measure", () => {
    expect(measureSimilarText(page("<p>Just a few words here.</p>"), page(prose("colombian", 4)), home)).toBeNull();
  });
});
