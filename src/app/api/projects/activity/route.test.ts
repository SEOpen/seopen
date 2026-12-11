import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ project: null as { id: number; name: string; workspaceId: number } | null, loadActivity: vi.fn() }));

vi.mock("@/lib/projects", () => ({ getCurrentProject: async () => mocks.project }));
vi.mock("@/lib/workspace/current", () => ({ currentTimeZone: async () => "UTC" }));
vi.mock("@/app/(app)/activity-load", () => ({ loadActivity: mocks.loadActivity }));

import { GET } from "./route";

beforeEach(() => {
  mocks.project = null;
  mocks.loadActivity.mockReset();
});

describe("GET /api/projects/activity", () => {
  it("answers with nothing, and reads nothing, when the session has no current project", async () => {
    const res = await GET();
    expect(await res.json()).toEqual({ project: null, runs: [], failed: [] });
    expect(mocks.loadActivity).not.toHaveBeenCalled();
  });

  it("reads the current project and no other: the request can't name one", async () => {
    mocks.project = { id: 7, name: "Mill Town", workspaceId: 2 };
    mocks.loadActivity.mockResolvedValue({ runs: [{ id: "rank" }], failed: [] });
    // The handler takes no request, so no query, body or header can point it at another project.
    expect(GET.length).toBe(0);
    const body = await (await GET()).json();
    expect(mocks.loadActivity).toHaveBeenCalledTimes(1);
    expect(mocks.loadActivity.mock.calls[0][0]).toBe(mocks.project);
    expect(body.project).toEqual({ id: 7, name: "Mill Town" });
    expect(body.runs).toEqual([{ id: "rank" }]);
  });

  it("sends a failed source as words and a link, never the stored error", async () => {
    mocks.project = { id: 7, name: "Mill Town", workspaceId: 2 };
    mocks.loadActivity.mockResolvedValue({
      runs: [],
      failed: [{ id: "rank", label: "Rankings", failure: { kind: "failed", noun: "check", at: "2026-11-07T06:00:00Z", day: "Nov 7", reason: "Google returned no results.", retry: true, next: { label: "View", href: "/rank" } } }],
    });
    const body = await (await GET()).json();
    expect(Object.keys(body.failed[0]).sort()).toEqual(["href", "id", "label", "line"]);
    expect(body.failed[0]).toMatchObject({ id: "rank", label: "Rankings", href: "/rank" });
  });

  it("is never cached, so one person's answer can't be served to another", async () => {
    expect((await GET()).headers.get("Cache-Control")).toBe("no-store");
    mocks.project = { id: 7, name: "Mill Town", workspaceId: 2 };
    mocks.loadActivity.mockResolvedValue({ runs: [], failed: [] });
    expect((await GET()).headers.get("Cache-Control")).toBe("no-store");
  });
});
