import { describe, expect, it } from "vitest";
import type { CheckFailure } from "@/lib/check-failure";
import { ATTENTION_CAP, buildAttention, type AttentionInput } from "./attention";

const failure = (over: Partial<CheckFailure> = {}): CheckFailure => ({ kind: "failed", noun: "check", at: "2026-11-07T06:00:00Z", day: "Nov 7", reason: "Google returned no results.", retry: true, next: { label: "View", href: "/rank" }, ...over });
const alert = (id: number, urgent: boolean) => ({ id, title: `Alert ${id}`, detail: `Why ${id}`, urgent, href: `/projects/3/alerts/${id}` });
const fix = (id: number) => ({ id, title: "Title too long", path: `/page-${id}`, issue: `Issue ${id}` });
const input = (over: Partial<AttentionInput> = {}): AttentionInput => ({
  failed: [],
  alerts: { open: [], total: 0, href: "/projects/3/alerts" },
  errorsUp: null,
  fixes: { top: [], total: 0 },
  searchConsoleConnected: true,
  ...over,
});

describe("buildAttention", () => {
  it("is empty when nothing needs attention", () => {
    expect(buildAttention(input())).toEqual({ items: [], more: [] });
  });

  it("orders kinds: failed checks, urgent alerts, new errors, other alerts, fixes, then setup", () => {
    const { items } = buildAttention(
      input({
        failed: [{ id: "rank", label: "Rankings", failure: failure() }],
        alerts: { open: [alert(1, false), alert(2, true)], total: 2, href: "/projects/3/alerts" },
        errorsUp: 4,
        fixes: { top: [fix(9)], total: 1 },
        searchConsoleConnected: false,
      }),
    );
    expect(items.map((i) => i.id)).toEqual(["failed:rank", "alert:2", "errors", "alert:1", "fix:9", "setup:gsc"]);
  });

  it("gives every item one action, and never one that spends", () => {
    const { items } = buildAttention(input({ failed: [{ id: "google", label: "Search Console", failure: failure({ kind: "reconnect", provider: "Google", next: { label: "Reconnect", href: "/gsc" } }) }], errorsUp: 1, fixes: { top: [fix(1)], total: 1 }, searchConsoleConnected: false }));
    expect(items.map((i) => i.action)).toEqual(["Reconnect", "Compare", "Fix", "Connect"]);
    for (const i of items) expect(i.href).not.toContain("run=");
  });

  it("says a failed check in the words the rest of the app uses, and quietly when it only never started", () => {
    const [loud] = buildAttention(input({ failed: [{ id: "rank", label: "Rankings", failure: failure() }] })).items;
    expect(loud).toMatchObject({ title: "Rankings", detail: "Last check failed Nov 7. Google returned no results.", tone: "bad" });
    const [quiet] = buildAttention(input({ failed: [{ id: "rank", label: "Rankings", failure: failure({ stuck: true }) }] })).items;
    expect(quiet.tone).toBeUndefined();
  });

  it("says a rise in errors as the net change it is, and nothing for a fall or no change", () => {
    expect(buildAttention(input({ errorsUp: 1 })).items[0]).toMatchObject({ title: "Errors are up 1 since the previous crawl", href: "/audit/compare", action: "Compare" });
    expect(buildAttention(input({ errorsUp: 1200 })).items[0].title).toBe("Errors are up 1,200 since the previous crawl");
    expect(buildAttention(input({ errorsUp: 0 })).items).toEqual([]);
    expect(buildAttention(input({ errorsUp: -3 })).items).toEqual([]);
  });

  it("caps the list and lets no kind crowd out the rest", () => {
    const { items, more } = buildAttention(
      input({
        alerts: { open: [alert(1, true), alert(2, true), alert(3, true), alert(4, true), alert(5, false), alert(6, false)], total: 9, href: "/projects/3/alerts" },
        fixes: { top: [fix(1), fix(2), fix(3)], total: 30 },
      }),
    );
    expect(items).toHaveLength(ATTENTION_CAP);
    expect(items.map((i) => i.id)).toEqual(["alert:1", "alert:2", "alert:3", "alert:5", "alert:6", "fix:1"]);
    expect(more).toEqual([
      { label: "4 more open alerts", href: "/projects/3/alerts" },
      { label: "29 more things to fix", href: "/fixes" },
    ]);
  });

  it("says how many more in the singular", () => {
    const { more } = buildAttention(input({ alerts: { open: [alert(1, true)], total: 2, href: "/a" }, fixes: { top: [fix(1)], total: 2 } }));
    expect(more.map((m) => m.label)).toEqual(["1 more open alert", "1 more thing to fix"]);
  });

  it("gives each other list with work in it one line, after the fixes and before setup", () => {
    const { items } = buildAttention(input({ fixes: { top: [fix(1)], total: 1 }, toIndex: 4, aiActions: 1, searchConsoleConnected: false }));
    expect(items.map((i) => i.id)).toEqual(["fix:1", "indexing", "ai", "setup:gsc"]);
    expect(items[1]).toMatchObject({ title: "4 pages are ready for an indexing request", href: "/indexing", action: "Review" });
    expect(items[2]).toMatchObject({ title: "1 AI visibility action is open", href: "/ai/actions", action: "Review" });
  });

  it("says nothing for a list with nothing in it", () => {
    expect(buildAttention(input({ toIndex: 0, aiActions: 0 })).items).toEqual([]);
  });

  it("keeps the other lists' lines when alerts and fixes would fill the cap", () => {
    const { items, more } = buildAttention(
      input({
        alerts: { open: [alert(1, true), alert(2, true), alert(3, true), alert(4, false)], total: 4, href: "/projects/3/alerts" },
        errorsUp: 2,
        fixes: { top: [fix(1), fix(2), fix(3)], total: 9 },
        toIndex: 3,
        aiActions: 2,
      }),
    );
    expect(items).toHaveLength(ATTENTION_CAP);
    expect(items.map((i) => i.id)).toEqual(["alert:1", "alert:2", "alert:3", "errors", "indexing", "ai"]);
    // What was cut is still counted, with a way to it.
    expect(more).toEqual([
      { label: "1 more open alert", href: "/projects/3/alerts" },
      { label: "9 more things to fix", href: "/fixes" },
    ]);
  });
});
