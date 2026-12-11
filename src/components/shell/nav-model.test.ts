import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DOCS_ORDER } from "@/lib/docs";
import { rules } from "@/plan-policy/rules";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { MOVED_ROUTES } from "@/lib/moved-routes";
import { adminNav, withAdminExtra, appNav, appPalette, breadcrumbs, filterPalette, moduleTabs, NAV_MODULES, pageProjectId, PALETTE_PATHS, resolveCurrentId, type NavGroup } from "./nav-model";

const lit = (groups: NavGroup[]) => groups.flatMap((g) => g.items).filter((i) => i.active).map((i) => i.label);
const labels = (groups: NavGroup[]) => groups.flatMap((g) => g.items.map((i) => i.label));
const item = (groups: NavGroup[], label: string) => groups.flatMap((g) => g.items).find((i) => i.label === label);

describe("resolveCurrentId", () => {
  const ids = [3, 5, 8];
  it("lets a URL naming a live project win", () => {
    expect(resolveCurrentId(ids, { path: "5", known: "8", server: 3 })).toBe(5);
  });
  it("ignores an archived project's URL", () => {
    expect(resolveCurrentId(ids, { path: "99", known: "8", server: 3 })).toBe(8);
  });
  it("falls back through what the server said to the first project", () => {
    expect(resolveCurrentId(ids, { path: null, known: null, server: 8 })).toBe(8);
    expect(resolveCurrentId(ids, { path: null, known: "99", server: 99 })).toBe(3);
  });
  it("has nothing to say with no projects", () => {
    expect(resolveCurrentId([], { path: "5", known: null, server: null })).toBeNull();
  });
});

describe("pageProjectId", () => {
  const ids = [3, 5];
  it("is the current project on a module's pages", () => {
    for (const page of ["/rank", "/rank/pages", "/audit/issues/x", "/gsc/queries", "/analytics", "/ai", "/ai/google", "/indexing/inspect", "/competitors", "/content/briefs/4", "/local", "/backlinks/links"]) {
      expect(pageProjectId(page, ids, 5)).toBe(5);
    }
  });
  it("is the project a URL names, even when another one is current", () => {
    expect(pageProjectId("/projects/3", ids, 5)).toBe(3);
    expect(pageProjectId("/projects/3/settings", ids, 5)).toBe(3);
    expect(pageProjectId("/projects/3/setup", ids, 5)).toBe(3);
  });
  it("is nothing for an archived project's URL", () => {
    expect(pageProjectId("/projects/99/settings", ids, 5)).toBeNull();
  });
  it("is nothing on account pages and research that needs no project", () => {
    for (const page of ["/billing", "/settings", "/docs", "/docs/features/rankings", "/agents", "/projects", "/projects/new", "/keywords", "/keywords/lists", "/domains/gap"]) {
      expect(pageProjectId(page, ids, 5)).toBeNull();
    }
  });
  it("doesn't take a path that only starts like a module for it", () => {
    expect(pageProjectId("/rankings", ids, 5)).toBeNull();
  });
  it("is the one project on home, and nothing on home with several", () => {
    expect(pageProjectId("/", [3], 3)).toBe(3);
    expect(pageProjectId("/", ids, 5)).toBeNull();
  });
});

describe("appNav", () => {
  it("groups the modules by the question they answer, in order", () => {
    const nav = appNav({ count: 2, currentId: 3, pathname: "/" });
    expect(nav.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      [undefined, ["All projects", "Overview"]],
      ["Site health", ["Site audit", "Fixes", "Indexing"]],
      ["Rankings", ["Rankings", "Keyword research", "Local SEO"]],
      ["Search performance", ["Search Console", "Analytics"]],
      ["AI", ["AI visibility", "Google AI"]],
      ["Competitors", ["Competitors", "Domain research", "Backlinks"]],
      ["Content", ["Content briefs", "Page refresh"]],
      [undefined, ["Alerts", "Agents", "Settings"]],
    ]);
  });
  it("with no projects, keeps only what needs none, under its own category", () => {
    const nav = appNav({ count: 0, currentId: null, pathname: "/" });
    expect(nav.map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      ["Rankings", ["Keyword research"]],
      ["Competitors", ["Domain research"]],
      [undefined, ["Agents"]],
    ]);
  });
  it("gives every row its own label and address", () => {
    const rows = appNav({ count: 2, currentId: 3, pathname: "/" }).flatMap((g) => g.items);
    expect(new Set(rows.map((r) => r.label)).size).toBe(rows.length);
    expect(new Set(rows.map((r) => r.href)).size).toBe(rows.length);
  });
  it("lights the row with the longest address that holds the page, and only that one", () => {
    const on = (pathname: string) => lit(appNav({ count: 2, currentId: 3, pathname }));
    expect(on("/ai")).toEqual(["AI visibility"]);
    expect(on("/ai/prompts/7")).toEqual(["AI visibility"]);
    expect(on("/ai/google")).toEqual(["Google AI"]);
    expect(on("/content/briefs/new")).toEqual(["Content briefs"]);
    expect(on("/content/refresh")).toEqual(["Page refresh"]);
    expect(on("/competitors/teardowns/2")).toEqual(["Competitors"]);
    expect(on("/indexing/indexnow")).toEqual(["Indexing"]);
    expect(on("/agents")).toEqual(["Agents"]);
  });
  it("with one project, has no All projects and lights Overview on /", () => {
    const nav = appNav({ count: 1, currentId: 3, pathname: "/" });
    expect(labels(nav)).not.toContain("All projects");
    expect(lit(nav)).toEqual(["Overview"]);
    expect(item(nav, "Overview")?.href).toBe("/projects/3");
  });
  it("with two projects, lights All projects on / and Overview on the project", () => {
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/" }))).toEqual(["All projects"]);
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/projects/3" }))).toEqual(["Overview"]);
  });
  it("points Settings at this project and lights only it there, and on guided setup, which is one of them", () => {
    const nav = appNav({ count: 2, currentId: 3, pathname: "/projects/3/settings" });
    expect(item(nav, "Settings")?.href).toBe("/projects/3/settings");
    expect(lit(nav)).toEqual(["Settings"]);
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/projects/3/setup" }))).toEqual(["Settings"]);
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/projects/3/settings/connections" }))).toEqual(["Settings"]);
  });
  it("leaves the page saying whose settings they are, since the workspace has its own", () => {
    const page = readFileSync(fileURLToPath(new URL("../../app/(app)/projects/[id]/settings/page.tsx", import.meta.url)), "utf8");
    expect(page).toContain(`<PageHeader title="Project settings"`);
    expect(page).toContain(`metadata = { title: "Project settings" }`);
  });
  it("points Alerts at this project and lights it on an alert's link too", () => {
    const nav = appNav({ count: 2, currentId: 3, pathname: "/projects/3/alerts/12" });
    expect(item(nav, "Alerts")?.href).toBe("/projects/3/alerts");
    expect(lit(nav)).toEqual(["Alerts"]);
  });

  it("keeps an archived project's settings with All projects", () => {
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/projects/99/settings" }))).toEqual(["All projects"]);
  });
  it("lights a module on its sub-pages, whole segments only", () => {
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/rank/pages" }))).toEqual(["Rankings"]);
    expect(lit(appNav({ count: 2, currentId: 3, pathname: "/rankings" }))).toEqual([]);
  });
  it("lights nothing and names no project before the data arrives", () => {
    const nav = appNav({ count: null, currentId: null, pathname: "" });
    expect(lit(nav)).toEqual([]);
    expect(item(nav, "Overview")?.href).toBe("/");
    expect(labels(nav)).not.toContain("All projects");
  });
  it("never links anywhere with a query, because run spends", () => {
    for (const g of appNav({ count: 2, currentId: 3, pathname: "/" })) for (const i of g.items) expect(i.href).not.toContain("?");
  });
  it("marks the modules the plan leaves out, where this copy has plans to name", () => {
    const nav = appNav({ count: 1, currentId: 3, pathname: "/", notIncluded: ["rank", "keywords"] });
    const marked = nav.flatMap((g) => g.items).filter((i) => i.badge);
    // A copy without plans includes everything, and says nothing even if asked.
    // Content briefs was a page of Keyword research, so it carries that module's mark.
    expect(marked.map((i) => i.label)).toEqual(rules.notIncludedLabel ? ["Rankings", "Keyword research", "Content briefs"] : []);
    for (const i of marked) expect(i.badge).toBe(rules.notIncludedLabel);
    expect(appNav({ count: 1, currentId: 3, pathname: "/" }).flatMap((g) => g.items).some((i) => i.badge)).toBe(false);
  });
  it("never locks the AI rows, whose Search Console part is on every plan", () => {
    const nav = appNav({ count: 1, currentId: 3, pathname: "/", notIncluded: ["ai", "rank"] });
    expect(item(nav, "AI visibility")?.badge).toBeUndefined();
    expect(item(nav, "Google AI")?.badge).toBeUndefined();
    expect(item(nav, "Rankings")?.badge).toBe(rules.notIncludedLabel || undefined);
  });
  it("gives a page that got its own row the plan mark of the module it was a page of", () => {
    const nav = appNav({ count: 1, currentId: 3, pathname: "/", notIncluded: ["keywords", "fixes", "google"] });
    for (const label of ["Content briefs", "Page refresh", "Indexing"]) expect(item(nav, label)?.badge, label).toBe(rules.notIncludedLabel || undefined);
  });
  it("never locks a row no plan gates: the competitor list, agents, alerts and settings", () => {
    const nav = appNav({ count: 1, currentId: 3, pathname: "/", notIncluded: [...NAV_MODULES] });
    for (const label of ["Competitors", "Agents", "Alerts", "Settings"]) expect(item(nav, label)?.badge).toBeUndefined();
  });
  it("asks the plan about every module it lists, and nothing that isn't one", () => {
    expect(NAV_MODULES).toEqual(expect.arrayContaining(["audit", "fixes", "google", "ga4", "rank", "keywords", "local", "ai", "backlinks", "domains"]));
    expect(NAV_MODULES).toHaveLength(10);
  });
});

describe("adminNav", () => {
  it("places an extra after the page it names, or last", () => {
    const core = [
      { href: "/a", label: "A", icon: "overview" as const },
      { href: "/b", label: "B", icon: "users" as const },
    ];
    const extra = [
      { href: "/x", label: "X", icon: "health" as const, after: "/a" },
      { href: "/y", label: "Y", icon: "spend" as const },
      { href: "/z", label: "Z", icon: "spend" as const, after: "/gone" },
    ];
    expect(withAdminExtra(core, extra).map((l) => l.label)).toEqual(["A", "X", "B", "Y", "Z"]);
    expect(withAdminExtra(core, []).map((l) => l.label)).toEqual(["A", "B"]);
  });

  it("lights Overview only on /admin itself", () => {
    expect(lit(adminNav("/admin"))).toEqual(["Overview"]);
    expect(lit(adminNav("/admin/users"))).toEqual(["Users"]);
  });
});

describe("the palette", () => {
  const groups = appPalette({ projects: [{ id: 3, name: "Mill Town", domain: "milltown.example" }], owner: false });
  it("never carries a query, because run spends", () => {
    for (const g of groups) for (const e of g.entries) expect(e.href).not.toContain("?");
  });
  it("keeps Admin from anyone who isn't an owner", () => {
    expect(groups.flatMap((g) => g.entries).some((e) => e.href === "/admin")).toBe(false);
    const owner = appPalette({ projects: [], owner: true });
    expect(owner.flatMap((g) => g.entries).some((e) => e.href === "/admin")).toBe(true);
  });
  it("matches every word across the label and hint", () => {
    const found = filterPalette(groups, "search pages").flatMap((g) => g.entries);
    expect(found.map((e) => e.href)).toEqual(["/gsc/pages", "/domains/pages"]);
    expect(filterPalette(groups, "console pages").flatMap((g) => g.entries).map((e) => e.href)).toEqual(["/gsc/pages"]);
  });
  it("calls a module's pages what its tab does, under the module's name", () => {
    const entry = (href: string) => groups.flatMap((g) => g.entries).find((e) => e.href === href);
    expect(entry("/domains/pages")).toMatchObject({ label: "Top pages", hint: "Domain research" });
    expect(entry("/backlinks/pages")).toMatchObject({ label: "Most-linked pages", hint: "Backlinks" });
    expect(entry("/ai/actions")).toMatchObject({ label: "Actions", hint: "AI visibility" });
    expect(entry("/competitors/teardowns")).toMatchObject({ label: "Teardowns", hint: "Competitors" });
    for (const m of ["/audit", "/fixes", "/rank", "/gsc", "/ai", "/backlinks", "/domains", "/keywords", "/indexing", "/competitors", "/analytics"]) {
      for (const t of moduleTabs(m).slice(1)) expect(entry(t.href)?.label, t.href).toBe(t.label);
    }
  });
  it("finds a page by a name it used to have", () => {
    const found = (query: string) => filterPalette(groups, query).flatMap((g) => g.entries.map((e) => e.href));
    expect(found("mcp")).toContain("/agents");
  });
  it("offers All projects only to a workspace with several", () => {
    const paths = (projects: { id: number; name: string; domain: string }[]) => appPalette({ projects, owner: false }).flatMap((g) => g.entries.map((e) => e.href));
    expect(paths([{ id: 3, name: "Mill Town", domain: "milltown.example" }])).not.toContain("/");
    expect(paths([{ id: 3, name: "Mill Town", domain: "milltown.example" }, { id: 5, name: "High Plains", domain: "highplains.example" }])).toContain("/");
  });
  it("finds a project by domain and drops empty groups", () => {
    const out = filterPalette(groups, "milltown");
    expect(out.map((g) => g.label)).toEqual(["Projects"]);
  });

  describe("for the current project", () => {
    const projects = [
      { id: 3, name: "Mill Town", domain: "milltown.example" },
      { id: 5, name: "High Plains", domain: "highplains.example" },
    ];
    const current = appPalette({ projects, owner: false, currentId: 5 });
    const hrefs = (query: string) => filterPalette(current, query).flatMap((g) => g.entries.map((e) => e.href));

    it("names its settings and finds them beside the other settings, first", () => {
      expect(hrefs("settings")).toEqual(["/projects/5/settings", "/rank/settings", "/settings", "/docs/account/workspace-settings"]);
      expect(current.find((g) => g.label === "This project")?.entries.find((e) => e.href === "/projects/5/settings")?.label).toBe("High Plains settings");
    });
    it("offers this project's pages first and the projects after them, with nothing typed", () => {
      expect(current.map((g) => g.label)).toEqual(["This project", "Projects", "Pages", "Docs"]);
      expect(current[0].entries.map((e) => e.label)).toEqual(["Overview", "Site audit", "Fixes", "Indexing", "Rankings", "Local SEO", "Search Console", "Analytics", "AI visibility", "Google AI", "Competitors", "Backlinks", "Content briefs", "Page refresh", "High Plains settings", "Guided setup", "Alerts"]);
      expect(current[0].entries[0].href).toBe("/projects/5");
    });
    it("still searches everything, with each page listed once", () => {
      expect(hrefs("rankings")).toEqual(["/rank", "/rank/competitors", "/rank/pages", "/rank/competing-pages", "/rank/checks", "/rank/settings", "/docs/features/rankings"]);
      expect(hrefs("mill")).toEqual(["/projects/3"]);
      expect(hrefs("domain research")).toContain("/domains/pages");
      const pages = current.filter((g) => g.label !== "Projects" && g.label !== "Docs").flatMap((g) => g.entries.map((e) => e.href));
      expect(new Set(pages).size).toBe(pages.length);
      const everyPage = groups.find((g) => g.label === "Pages")!.entries.map((e) => e.href);
      expect(pages).toEqual(expect.arrayContaining(everyPage));
    });
    it("finds them under the name the sidebar and the page use", () => {
      expect(hrefs("project settings")).toEqual(["/projects/5/settings"]);
    });
    it("finds guided setup, by name and by the project", () => {
      expect(hrefs("guided setup")).toEqual(["/projects/5/setup"]);
      expect(hrefs("setup high plains")).toEqual(["/projects/5/setup"]);
    });
    it("offers them only for the current project", () => {
      expect(hrefs("settings")).not.toContain("/projects/3/settings");
      expect(hrefs("setup")).not.toContain("/projects/3/setup");
    });
    it("has neither before the data arrives, or for a project it doesn't list", () => {
      expect(appPalette({ projects: [], owner: false }).map((g) => g.label)).toEqual(["Pages", "Docs"]);
      expect(appPalette({ projects, owner: false, currentId: 99 }).map((g) => g.label)).toEqual(["Projects", "Pages", "Docs"]);
    });
    it("never carries a query, because run spends", () => {
      for (const g of current) for (const e of g.entries) expect(e.href).not.toContain("?");
    });
  });

  describe("the docs pages", () => {
    const docs = groups.find((g) => g.label === "Docs")?.entries ?? [];

    it.skipIf(!rules.hasPlans)("has every docs page once, in the docs' order, under its sidebar label", () => {
      expect(docs.map((e) => e.href)).toEqual(DOCS_ORDER.map((p) => `/docs/${p.slug}`));
      expect(docs.map((e) => e.label)).toEqual(DOCS_ORDER.map((p) => p.label));
    });
    it.skipIf(rules.hasPlans)("leaves out the plan and credit pages on a copy without plans, and keeps the rest in order", () => {
      const kept = DOCS_ORDER.filter((p) => p.slug !== "account/billing" && p.slug !== "getting-started/credits-and-limits");
      expect(kept.length).toBe(DOCS_ORDER.length - 2);
      expect(docs.map((e) => e.href)).toEqual(kept.map((p) => `/docs/${p.slug}`));
      expect(docs.map((e) => e.label)).not.toContain("Plans and billing");
    });
    it("is found by name and by the word docs", () => {
      const found = (query: string) => filterPalette(groups, query).flatMap((g) => g.entries.map((e) => e.href));
      expect(found("docs rankings")).toEqual(["/docs/features/rankings"]);
      expect(found("site audit")).toContain("/docs/features/site-audit");
      expect(found("posthog")).toEqual(["/docs/getting-started/connect-posthog"]);
      // Plausible is the owner's for now (src/modules/plausible/gate.ts), so the search doesn't offer it.
      expect(found("plausible")).toEqual([]);
    });
  });
});

/** Every page folder under a route group, as the address it serves: no groups, no private folders. */
function pagePaths(dir: string, at = ""): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isFile() && e.name === "page.tsx") out.push(at || "/");
    if (e.isDirectory() && !e.name.startsWith("_")) out.push(...pagePaths(path.join(dir, e.name), e.name.startsWith("(") ? at : `${at}/${e.name}`));
  }
  return out;
}

describe("the palette and the route folders", () => {
  const APP = path.join(process.cwd(), "src/app/(app)");
  /**
   * Pages Cmd+K leaves out on purpose: each needs something in its address first, or isn't a
   * destination. A new page belongs in the sidebar's table (and so in Cmd+K) or here with its reason.
   */
  const NOT_OFFERED: Record<string, string> = {
    "/gsc/page": "one page's drilldown: needs ?url=",
    "/gsc/query": "one query's drilldown: needs ?q=",
    "/projects": "redirects to /",
    "/dev/cards": "the card preview, for development only",
  };
  const staticPages = pagePaths(APP).filter((p) => !p.includes("["));

  it("offers every page that needs nothing in its address", () => {
    const missing = staticPages.filter((p) => !PALETTE_PATHS.includes(p) && !(p in NOT_OFFERED));
    expect(missing).toEqual([]);
  });
  it("offers only pages that exist, apart from the docs and a cloud copy's own pages", () => {
    // /docs is the marketing site's; the plans page is in a copy with plans, whose folder a public tree lacks.
    const elsewhere = new Set(["/docs", ...(rules.plansHref ? [rules.plansHref] : [])]);
    expect(PALETTE_PATHS.filter((p) => !staticPages.includes(p) && !elsewhere.has(p))).toEqual([]);
  });
  it("keeps its list of exceptions to pages that are still there", () => {
    expect(Object.keys(NOT_OFFERED).filter((p) => !staticPages.includes(p))).toEqual([]);
  });
  it("offers each page once", () => {
    expect(new Set(PALETTE_PATHS).size).toBe(PALETTE_PATHS.length);
  });
  it("has a page behind every tab, and no tab at an address that moved", () => {
    const moved = new Set(MOVED_ROUTES.map((r) => r.source));
    for (const m of ["/audit", "/fixes", "/rank", "/gsc", "/ai", "/backlinks", "/domains", "/keywords", "/indexing", "/competitors", "/analytics"]) {
      for (const t of moduleTabs(m)) {
        expect(staticPages, t.href).toContain(t.href);
        expect(moved.has(t.href), t.href).toBe(false);
      }
    }
  });
  it("leaves no page at an address that moved", () => {
    const all = pagePaths(APP);
    for (const r of MOVED_ROUTES) if (!r.source.includes(":")) expect(all, r.source).not.toContain(r.source);
  });
});

describe("breadcrumbs", () => {
  const project = { id: 3, name: "Mill Town" };
  it("names the project alone on its Overview", () => {
    expect(breadcrumbs("/projects/3", project)).toEqual([{ label: "Mill Town" }]);
  });
  it("puts a project's own pages under it", () => {
    expect(breadcrumbs("/projects/3/settings", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Settings" }]);
    expect(breadcrumbs("/projects/3/setup", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Settings", href: "/projects/3/settings" }, { label: "Guided setup" }]);
    expect(breadcrumbs("/projects/3/settings/connections", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Settings", href: "/projects/3/settings" }, { label: "Connections" }]);
    expect(breadcrumbs("/projects/3/alerts", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Alerts" }]);
  });
  it("names the project, then the module, on a module's first page", () => {
    expect(breadcrumbs("/rank", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Rankings" }]);
    expect(breadcrumbs("/ai/google", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Google AI" }]);
  });
  it("adds the tab, and links the module back", () => {
    expect(breadcrumbs("/rank/pages", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Rankings", href: "/rank" }, { label: "Pages" }]);
    expect(breadcrumbs("/indexing/indexnow", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Indexing", href: "/indexing" }, { label: "IndexNow" }]);
  });
  it("ends a detail page on the list it belongs to, as a link back", () => {
    expect(breadcrumbs("/rank/42", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Rankings", href: "/rank" }]);
    expect(breadcrumbs("/ai/prompts/7", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "AI visibility", href: "/ai" }, { label: "Prompts", href: "/ai/prompts" }]);
    expect(breadcrumbs("/competitors/teardowns/2", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Competitors", href: "/competitors" }, { label: "Teardowns", href: "/competitors/teardowns" }]);
    expect(breadcrumbs("/content/briefs/new", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Content briefs", href: "/content/briefs" }]);
  });
  it("leaves the project out of research that needs none, and says nothing where the title says it all", () => {
    expect(breadcrumbs("/keywords", project)).toEqual([]);
    expect(breadcrumbs("/keywords/ideas", project)).toEqual([{ label: "Keyword research", href: "/keywords" }, { label: "Ideas" }]);
    expect(breadcrumbs("/domains/gap", null)).toEqual([{ label: "Domain research", href: "/domains" }, { label: "Keyword gap" }]);
  });
  it("is empty on All projects, the account's pages and another project's address", () => {
    for (const page of ["/", "/settings", "/billing", "/agents", "/projects/new", "/projects/9/settings", "/rankings"]) expect(breadcrumbs(page, project), page).toEqual([]);
  });
  it("leads a detail page back through the list it belongs to, though its address isn't under it", () => {
    expect(breadcrumbs("/gsc/query", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Search Console", href: "/gsc" }, { label: "Queries", href: "/gsc/queries" }]);
    expect(breadcrumbs("/gsc/page", project)).toEqual([{ label: "Mill Town", href: "/projects/3" }, { label: "Search Console", href: "/gsc" }, { label: "Pages", href: "/gsc/pages" }]);
  });
  it("still names the module before the project is known", () => {
    expect(breadcrumbs("/rank/pages", null)).toEqual([{ label: "Rankings", href: "/rank" }, { label: "Pages" }]);
    expect(breadcrumbs("/rank", null)).toEqual([]);
  });
  it("never carries a query, because run spends", () => {
    for (const page of ["/rank/pages", "/content/refresh", "/backlinks/review", "/projects/3/setup"]) for (const c of breadcrumbs(page, project)) expect(c.href ?? "").not.toContain("?");
  });
});
