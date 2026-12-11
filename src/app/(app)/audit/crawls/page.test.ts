import type { ReactElement, ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Refusal } from "@/lib/billing/errors";
import { CheckFailureCallout } from "@/components/ui/check-failure-callout";
import { CrawlForm } from "@/modules/audit/components/crawl-form";

const history = vi.hoisted(() => ({ current: [] as unknown[] }));
const refusal = vi.hoisted(() => ({ current: null as Refusal | null }));
const finished = vi.hoisted(() => ({ current: null as unknown }));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ usePathname: () => "/audit/crawls", useRouter: () => ({ refresh() {} }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/lib/projects", async (original) => ({ ...(await original<typeof import("@/lib/projects")>()), getCurrentProject: async () => ({ id: 1, workspaceId: 7, name: "p", domain: "example.com" }) }));
vi.mock("@/lib/workspace/current", async (original) => ({ ...(await original<typeof import("@/lib/workspace/current")>()), currentTimeZone: async () => "UTC", currentWorkspace: async () => ({ id: 7, plan: "starter" }) }));
vi.mock("@/lib/billing/check-gate", () => ({ checkGate: async () => () => refusal.current }));
// Workspace 7 is whatever another test left in seopen_test, so the spend banner's state is fixed here: nothing refused.
vi.mock("@/lib/billing/spend", async (original) => ({ ...(await original<typeof import("@/lib/billing/spend")>()), spendState: async () => ({ refusal: null }) }));
vi.mock("@/modules/audit/crawl", async (original) => ({ ...(await original<typeof import("@/modules/audit/crawl")>()), activeCrawl: async () => null, getSettings: async () => ({ maxPages: 100, weeklyEnabled: false }) }));
vi.mock("@/modules/audit/queries", async (original) => ({
  ...(await original<typeof import("@/modules/audit/queries")>()),
  resolveCrawl: async () => ({ crawl: finished.current, previous: null, all: finished.current ? [finished.current] : [] }),
  listCrawls: async () => history.current,
}));

const { default: CrawlsPage } = await import("./page");

/** Every element of a kind in what the page returned, without rendering its async children. */
function find<P>(node: ReactNode, type: unknown, out: ReactElement<P>[] = []): ReactElement<P>[] {
  if (Array.isArray(node)) node.forEach((n) => find(n, type, out));
  else if (node && typeof node === "object" && "props" in node) {
    const el = node as ReactElement<{ children?: ReactNode }>;
    if (el.type === type) out.push(el as unknown as ReactElement<P>);
    find(el.props.children, type, out);
  }
  return out;
}

const crawl = (error: string | null) => ({ id: 1, status: "failed", error, trigger: "manual", createdAt: new Date("2026-11-07T10:00:00Z"), pagesCrawled: 0, healthScore: null, errors: 0, warnings: 0, costUsd: 0 });
const open = async () => (await CrawlsPage()) as ReactElement;

beforeEach(() => {
  refusal.current = null;
  finished.current = null;
});

describe("/audit/crawls' New crawl form", () => {
  const form = (page: ReactElement) => find<{ disabledReason?: string | null }>(page, CrawlForm)[0].props;

  it("says this week's Free audit is used before Start crawl is clicked, not after", async () => {
    history.current = [];
    refusal.current = { code: "free_audit", upgradable: false, message: "The Free plan includes one site audit a week, and this week's has been used." };
    expect(form(await open()).disabledReason).toBe(refusal.current.message);
  });

  it("is on when nothing refuses it", async () => {
    history.current = [];
    expect(form(await open()).disabledReason).toBeFalsy();
  });

  // Before any results Start crawl runs on one click, as it did for the first crawl, whatever the last one died of.
  it.each(["Timed out", "50000 Internal Error.", "40501 Invalid Field"])("starts on one click with no results yet, after a crawl that failed with %s", async (error) => {
    history.current = [crawl(error)];
    expect(find<{ first: boolean }>(await open(), CrawlForm)[0].props.first).toBe(true);
  });

  it("asks first once there are results to look at", async () => {
    const done = { id: 2, status: "done", error: null, trigger: "manual", createdAt: new Date("2026-11-07T10:00:00Z"), finishedAt: new Date("2026-11-07T10:20:00Z"), pagesCrawled: 40, maxPages: 100, enableJavascript: false, healthScore: 81, errors: 3, warnings: 0, notices: 0, costUsd: 0 };
    finished.current = done;
    history.current = [crawl("50000 Internal Error."), done];
    expect(find<{ first: boolean }>(await open(), CrawlForm)[0].props.first).toBe(false);
  });
});

describe("/audit/crawls after a failed crawl", () => {
  it("says why, without a link to the form it is already beside", async () => {
    history.current = [crawl("Timed out")];
    const [callout] = find<{ title: string; link?: { href: string } | null }>(await open(), CheckFailureCallout);
    expect(callout.props.title).toMatch(/^Last crawl failed/);
    expect(callout.props.link ?? null).toBeNull();
  });
});
