import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { testDb } from "@/db/test-db";

/**
 * Which projects the Monday schedule re-crawls, against seopen_test, under either default the plan
 * rules give (`weeklyAuditByDefault`): off, only projects someone turned on; on, every project
 * nobody turned off, including one with no settings row yet. Saving other settings keeps the default.
 */

vi.mock("server-only", () => ({}));
const flag = vi.hoisted(() => ({ on: false }));
vi.mock("@/plan-policy/rules", async (original) => {
  const m = await original<typeof import("@/plan-policy/rules")>();
  return {
    ...m,
    rules: new Proxy(m.rules, { get: (target, key) => (key === "weeklyAuditByDefault" ? flag.on : Reflect.get(target, key)) }),
  };
});

const ready = await testDb();

const { db } = await import("@/db");
const s = await import("@/db/schema");
const { getSettings, projectsWithWeeklyCrawl, saveSettings } = await import("./crawl");
const { projectScope } = await import("@/lib/workspace");

/** A workspace with three projects: no settings row, the re-crawl turned on, and turned off. */
async function seed() {
  const [ws] = await db.insert(s.workspaces).values({ name: `weekly-${randomUUID()}`, plan: "internal" }).returning();
  const add = async (name: string) =>
    (await db.insert(s.projects).values({ workspaceId: ws.id, name, domain: `${randomUUID().slice(0, 8)}.example.com` }).returning())[0];
  const unset = await add("unset");
  const on = await add("on");
  const off = await add("off");
  await saveSettings(projectScope(on), { weeklyEnabled: true });
  await saveSettings(projectScope(off), { weeklyEnabled: false });
  return { ws, unset, on, off };
}

const picked = async (workspaceId: number) =>
  (await projectsWithWeeklyCrawl())
    .filter((p) => p.workspaceId === workspaceId)
    .map((p) => p.projectId)
    .sort((a, b) => a - b);

describe.skipIf(!ready)("the weekly re-crawl's default", () => {
  it("re-crawls only projects someone turned on when the default is off", async () => {
    flag.on = false;
    const { ws, unset, on } = await seed();
    expect(await picked(ws.id)).toEqual([on.id]);
    expect((await getSettings(projectScope(unset))).weeklyEnabled).toBe(false);
  });

  it("re-crawls every project nobody turned off when the default is on", async () => {
    flag.on = true;
    const { ws, unset, on } = await seed();
    expect(await picked(ws.id)).toEqual([unset.id, on.id].sort((a, b) => a - b));
    expect((await getSettings(projectScope(unset))).weeklyEnabled).toBe(true);
  });

  it("keeps the default on when a first crawl saves its page settings", async () => {
    flag.on = true;
    const { ws, unset, on } = await seed();
    await saveSettings(projectScope(unset), { maxPages: 100 });
    expect((await getSettings(projectScope(unset))).weeklyEnabled).toBe(true);
    expect(await picked(ws.id)).toEqual([unset.id, on.id].sort((a, b) => a - b));
  });
});
