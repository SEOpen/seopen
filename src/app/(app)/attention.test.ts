import { describe, expect, it } from "vitest";
import type { CheckFailure } from "@/lib/check-failure";
import { ATTENTION_CAP, buildAttention, type AttentionInput } from "./attention";

const failure = (over: Partial<CheckFailure> = {}): CheckFailure => ({ kind: "failed", noun: "check", at: "2026-11-07T06:00:00Z", day: "Nov 7", reason: "Google returned no results.", retry: true, next: { label: "View", href: "/rank" }, ...over });
const alert = (id: number, urgent: boolean) => ({ id, title: `Alert ${id}`, detail: `Why ${id}`, urgent, href: `/projects/3/alerts/${id}` });
const fix = (id: number) => ({ id, title: "Title too long", path: `/page-${id}`, issue: `Issue ${id}` });
const input = (over: Partial<AttentionInput> = {}): AttentionInput => ({
  failed: [],
  alerts: { open: [], total: 0, href: "/projects/3/alerts" },
  newErrors: null,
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
        newErrors: 4,
        fixes: { top: [fix(9)], total: 1 },
        searchConsoleConnected: false,
      }),
    );
    expect(items.map((i) => i.id)).toEqual(["failed:rank", "alert:2", "errors", "alert:1", "fix:9", "setup:gsc"]);
  });

  it("gives every item one action, and never one that spends", () => {
    const { items } = buildAttention(input({ failed: [{ id: "google", label: "Search Console", failure: failure({ kind: "reconnect", provider: "Google", next: { label: "Reconnect", href: "/gsc" } }) }], newErrors: 1, fixes: { top: [fix(1)], total: 1 }, searchConsoleConnected: false }));
    expect(items.map((i) => i.action)).toEqual(["Reconnect", "See them", "Fix", "Connect"]);
    for (const i of items) expect(i.href).not.toContain("run=");
  });

  it("says a failed check in the words the rest of the app uses, and quietly when it only never started", () => {
    const [loud] = buildAttention(input({ failed: [{ id: "rank", label: "Rankings", failure: failure() }] })).items;
    expect(loud).toMatchObject({ title: "Rankings", detail: "Last check failed Nov 7. Google returned no results.", tone: "bad" });
    const [quiet] = buildAttention(input({ failed: [{ id: "rank", label: "Rankings", failure: failure({ stuck: true }) }] })).items;
    expect(quiet.tone).toBeUndefined();
  });

  it("counts new errors in the singular and the plural, and skips none or fewer", () => {
    expect(buildAttention(input({ newErrors: 1 })).items[0].title).toBe("1 new error in the latest crawl");
    expect(buildAttention(input({ newErrors: 1200 })).items[0].title).toBe("1,200 new errors in the latest crawl");
    expect(buildAttention(input({ newErrors: 0 })).items).toEqual([]);
    expect(buildAttention(input({ newErrors: -3 })).items).toEqual([]);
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
});
