import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { getRedirectUrl, getRewrittenUrl, isRewrite, unstable_getResponseFromNextConfig } from "next/experimental/testing/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { APP_PREFIXES, isAppPath } from "./hosts";

const APP_DIR = path.join(process.cwd(), "src/app");

/**
 * App prefixes whose folders only getseopen.com has (Billing, Stripe's checkout, portal and webhook
 * routes, and public sign-up's pages). The public tree lacks them, and the proxy listing them there
 * is harmless: the page doesn't exist, so it answers 404.
 */
const CLOUD_ONLY = ["/billing", "/api/billing", "/api/webhooks", "/sign-up", "/set-password", "/verify-email"];

/** Route folders directly under a directory: no files, no private `_folders`, no groups. None when it doesn't exist. */
function routeFolders(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith("_") && !e.name.startsWith("("))
    .map((e) => e.name);
}

describe("APP_PREFIXES", () => {
  it("lists every app, auth and API folder, and nothing else", () => {
    const expected = [
      ...routeFolders(path.join(APP_DIR, "(app)")).map((f) => `/${f}`),
      ...routeFolders(path.join(APP_DIR, "(admin)")).map((f) => `/${f}`),
      ...routeFolders(path.join(APP_DIR, "(auth)")).map((f) => `/${f}`),
      ...routeFolders(path.join(APP_DIR, "api")).filter((f) => f !== "public").map((f) => `/api/${f}`),
      ...routeFolders(path.join(APP_DIR, ".well-known")).map((f) => `/.well-known/${f}`),
      "/ingest",
      "/login",
    ];
    const listed = APP_PREFIXES.filter((p) => expected.includes(p) || !CLOUD_ONLY.includes(p));
    expect([...listed].sort()).toEqual([...new Set(expected)].sort());
  });

  it("never claims a marketing folder", () => {
    for (const f of routeFolders(path.join(APP_DIR, "(site)"))) expect(isAppPath(`/${f}`)).toBe(false);
  });

  it("matches whole segments only", () => {
    expect(isAppPath("/rank")).toBe(true);
    expect(isAppPath("/rank/x")).toBe(true);
    expect(isAppPath("/rankings")).toBe(false);
    expect(isAppPath("/guide")).toBe(false);
    expect(isAppPath("/docs")).toBe(false);
    expect(isAppPath("/ai-visibility")).toBe(false);
    expect(isAppPath("/api/public/tools/x")).toBe(false);
    expect(isAppPath("/api/auth/get-session")).toBe(true);
  });
});

describe("next.config.ts host rules", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  async function config(split: boolean) {
    vi.stubEnv("SEOPEN_SITE_HOST", split ? "getseopen.com" : "");
    vi.stubEnv("SEOPEN_APP_HOST", split ? "app.getseopen.com" : "");
    vi.resetModules();
    return (await import("../../next.config")).default;
  }

  const at = async (url: string, split = true) => unstable_getResponseFromNextConfig({ url, nextConfig: await config(split) });

  it("sends app paths on the site host to the app host, keeping the query", async () => {
    const res = await at("https://getseopen.com/api/google/callback?code=abc&state=xyz");
    expect(res.status).toBe(308);
    expect(getRedirectUrl(res)).toBe("https://app.getseopen.com/api/google/callback?code=abc&state=xyz");
    expect(getRedirectUrl(await at("https://getseopen.com/sign-in"))).toBe("https://app.getseopen.com/sign-in");
    expect(getRedirectUrl(await at("https://getseopen.com/rank/settings"))).toBe("https://app.getseopen.com/rank/settings");
    expect(getRedirectUrl(await at("https://getseopen.com/login"))).toBe("https://app.getseopen.com/login");
    expect(getRedirectUrl(await at("https://getseopen.com/.well-known/oauth-authorization-server"))).toBe("https://app.getseopen.com/.well-known/oauth-authorization-server");
  });

  it("keeps marketing paths, unknown paths and the free-tool API on the site host", async () => {
    for (const p of ["/pricing", "/guides/geo-vs-seo", "/no-such-page", "/api/public/tools/x", "/sitemap.xml"]) {
      const res = await at(`https://getseopen.com${p}`);
      expect(getRedirectUrl(res)).toBeNull();
      expect(isRewrite(res)).toBe(false);
    }
  });

  it("shows the landing page at / on the site host and keeps /landing out of results", async () => {
    const res = await at("https://getseopen.com/");
    expect(isRewrite(res)).toBe(true);
    expect(getRewrittenUrl(res)).toBe("https://getseopen.com/landing");
    expect(getRedirectUrl(await at("https://getseopen.com/landing"))).toBe("https://getseopen.com/");
  });

  it("marks every app host response noindex and leaves the site host indexable", async () => {
    expect((await at("https://app.getseopen.com/rank")).headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect((await at("https://getseopen.com/pricing")).headers.get("x-robots-tag")).toBeNull();
  });

  it("stops other sites framing the app host, and leaves the site host alone", async () => {
    for (const p of ["/", "/rank", "/sign-in", "/connect", "/api/mcp"]) {
      const res = await at(`https://app.getseopen.com${p}`);
      expect(res.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
      expect(res.headers.get("x-frame-options")).toBe("DENY");
    }
    const site = await at("https://getseopen.com/pricing");
    expect(site.headers.get("content-security-policy")).toBeNull();
    expect(site.headers.get("x-frame-options")).toBeNull();
  });

  it("sends nosniff and a referrer policy on the app host only", async () => {
    for (const p of ["/", "/rank", "/sign-in", "/api/mcp"]) {
      const res = await at(`https://app.getseopen.com${p}`);
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    }
    const site = await at("https://getseopen.com/pricing");
    expect(site.headers.get("x-content-type-options")).toBeNull();
    expect(site.headers.get("referrer-policy")).toBeNull();
  });

  it("sends the security headers on every path of a one-host copy, without noindex", async () => {
    for (const p of ["/", "/rank", "/sign-in", "/pricing", "/api/mcp"]) {
      const res = await at(`http://127.0.0.1:4100${p}`, false);
      expect(res.headers.get("content-security-policy")).toBe("frame-ancestors 'none'");
      expect(res.headers.get("x-frame-options")).toBe("DENY");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
      expect(res.headers.get("x-robots-tag")).toBeNull();
    }
  });

  it("still drops trailing slashes, except on PostHog's /ingest API", async () => {
    for (const split of [true, false]) {
      const origin = split ? "https://getseopen.com" : "https://preview.seopen.example";
      const res = await at(`${origin}/pricing/?a=1`, split);
      expect(res.status).toBe(308);
      expect(getRedirectUrl(res)).toBe(`${origin}/pricing?a=1`);
    }
    expect(getRedirectUrl(await at("https://preview.seopen.example/pricing", false))).toBeNull();
    expect(getRedirectUrl(await at("https://preview.seopen.example/", false))).toBeNull();
    // No redirect and no rewrite from the config: src/proxy.ts relays /ingest itself (src/proxy.test.ts).
    for (const [url, split] of [["https://preview.seopen.example/ingest/e/", false], ["https://getseopen.com/ingest/e/", true], ["https://app.getseopen.com/ingest/flags/?v=2", true]] as const) {
      const ingest = await at(url, split);
      expect(getRedirectUrl(ingest), url).toBeNull();
      expect(isRewrite(ingest), url).toBe(false);
    }
  });

  it("sends a page that moved to where it is now, keeping what followed and the query", async () => {
    const one = async (from: string) => getRedirectUrl(await at(`https://preview.seopen.example${from}`, false));
    expect(await one("/ga4")).toBe("https://preview.seopen.example/analytics");
    expect(await one("/ga4?posthog_connected=1")).toBe("https://preview.seopen.example/analytics?posthog_connected=1");
    expect(await one("/gsc/indexing")).toBe("https://preview.seopen.example/indexing");
    expect(await one("/gsc/inspect?url=https%3A%2F%2Ffernhill.example%2Fa")).toBe("https://preview.seopen.example/indexing/inspect?url=https%3A%2F%2Ffernhill.example%2Fa");
    expect(await one("/gsc/sitemaps")).toBe("https://preview.seopen.example/indexing/sitemaps");
    expect(await one("/keywords/briefs")).toBe("https://preview.seopen.example/content/briefs");
    expect(await one("/keywords/briefs/12")).toBe("https://preview.seopen.example/content/briefs/12");
    expect(await one("/keywords/briefs/12/markdown")).toBe("https://preview.seopen.example/content/briefs/12/markdown");
    expect(await one("/fixes/refresh?url=https%3A%2F%2Ffernhill.example%2Fa")).toBe("https://preview.seopen.example/content/refresh?url=https%3A%2F%2Ffernhill.example%2Fa");
    expect(await one("/domains/teardowns/4")).toBe("https://preview.seopen.example/competitors/teardowns/4");
    expect(await one("/backlinks/toxic")).toBe("https://preview.seopen.example/backlinks/review");
    expect(await one("/backlinks/toxic/disavow?project=3")).toBe("https://preview.seopen.example/backlinks/review/disavow?project=3");
    expect(await one("/rank/cannibalization")).toBe("https://preview.seopen.example/rank/competing-pages");
    expect((await at("https://preview.seopen.example/ga4", false)).status).toBe(308);
  });

  it("leaves the pages that didn't move, and their neighbours, alone", async () => {
    for (const p of ["/gsc", "/gsc/pages", "/keywords", "/keywords/lists", "/fixes", "/domains", "/domains/gap", "/backlinks", "/backlinks/gap", "/rank", "/analytics", "/ga4x"]) {
      expect(getRedirectUrl(await at(`https://preview.seopen.example${p}`, false)), p).toBeNull();
    }
  });

  it("moves an old address on the app host too, before the proxy could take it for a marketing page", async () => {
    expect(getRedirectUrl(await at("https://app.getseopen.com/ga4"))).toBe("https://app.getseopen.com/analytics");
    expect(getRedirectUrl(await at("https://app.getseopen.com/gsc/indexing"))).toBe("https://app.getseopen.com/indexing");
    // On the site host an old address still ends on the app host: first to its new address, then across.
    expect(getRedirectUrl(await at("https://getseopen.com/ga4"))).toBe("https://getseopen.com/analytics");
    expect(getRedirectUrl(await at("https://getseopen.com/analytics"))).toBe("https://app.getseopen.com/analytics");
    expect(getRedirectUrl(await at("https://getseopen.com/gsc/indexing"))).toBe("https://app.getseopen.com/gsc/indexing");
  });

  it("adds no host rules on one host", async () => {
    expect(getRedirectUrl(await at("https://preview.seopen.example/rank", false))).toBeNull();
    expect(isRewrite(await at("https://preview.seopen.example/", false))).toBe(false);
    expect(getRedirectUrl(await at("https://preview.seopen.example/login", false))).toBe("https://preview.seopen.example/sign-in");
  });
});
