import { describe, expect, it, vi } from "vitest";

const redirect = vi.hoisted(() =>
  vi.fn((to: string) => {
    throw new Error(`redirect:${to}`);
  }),
);

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("@/modules/backlinks/header", () => ({ param: (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v), resolveTarget: async () => ({ target: null, invalid: null, project: null, isProjectDomain: false, workspaceId: 7 }) }));
vi.mock("@/modules/backlinks/api", () => ({ LIST_LIMIT: 500 }));

const { default: LinksPage } = await import("./page");

const open = (searchParams: Record<string, string>) => LinksPage({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) } as Parameters<typeof LinksPage>[0]);

describe("the old By page linked to view", () => {
  it("opens the Most-linked pages tab, with its domain and filters", async () => {
    await expect(open({ q: "example.com", view: "page", status: "new", follow: "dofollow" })).rejects.toThrow("redirect:/backlinks/pages?q=example.com&status=new&follow=dofollow");
    await expect(open({ view: "page" })).rejects.toThrow("redirect:/backlinks/pages");
  });

  it("never carries run, which would spend on arrival", async () => {
    await expect(open({ q: "example.com", view: "page", run: "1" })).rejects.toThrow(/^redirect:\/backlinks\/pages\?q=example\.com$/);
  });

  it("leaves the other views where they are", async () => {
    redirect.mockClear();
    await open({ q: "example.com", view: "domain" });
    expect(redirect).not.toHaveBeenCalled();
  });
});
