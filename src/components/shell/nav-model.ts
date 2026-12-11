/**
 * What the sidebar lists and which item is lit, as pure functions so the rules are tested without a
 * browser. The number of projects changes the shape:
 *   none      only what needs no project; the switcher offers the first project.
 *   one       no All projects; Overview is that project and is also lit on /.
 *   two up    All projects owns / and everything that isn't one live project's page.
 * `count: null` is the Suspense fallback: every label, nothing lit, nothing that names a project.
 */

import { adminExtra } from "@/admin-extra";
import { DOCS_ORDER, docsPath } from "@/lib/docs";
import type { AdminLink } from "./admin-link";
import { rules } from "@/plan-policy/rules";

export type NavIconKey =
  | "all"
  | "overview"
  | "rank"
  | "audit"
  | "fixes"
  | "indexing"
  | "gsc"
  | "ga4"
  | "ai"
  | "googleAi"
  | "mcp"
  | "local"
  | "backlinks"
  | "competitors"
  | "briefs"
  | "refresh"
  | "settings"
  | "alerts"
  | "keywords"
  | "domains"
  | "workspaces"
  | "users"
  | "waitlist"
  | "health"
  | "spend"
  | "runbook";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIconKey;
  active: boolean;
  /** Said beside the label when the workspace's plan doesn't include the module (`rules.notIncludedLabel`). */
  badge?: string;
}

export interface NavGroup {
  /** Omitted for a group that needs no heading. */
  label?: string;
  items: NavItem[];
}

const under = (href: string, pathname: string) => pathname === href || pathname.startsWith(`${href}/`);

/** The project a /projects/<id> URL names, read on its own so this module stays free of imports. */
const pathProject = (pathname: string) => /^\/projects\/(\d+)(?:\/|$)/.exec(pathname)?.[1] ?? null;

/**
 * The project the shell shows. The URL wins while it names a live project; then the last one a URL
 * or the server named; then what the layout rendered with; then the first. An archived project's
 * settings page names a project the list doesn't have, so it can't win, and the switcher never
 * shows a name it can't offer.
 */
export function resolveCurrentId(ids: readonly number[], candidates: { path: string | null; known: string | null; server: number | null }): number | null {
  const live = (v: string | number | null) => {
    const n = Number(v);
    return v != null && v !== "" && ids.includes(n) ? n : null;
  };
  return live(candidates.path) ?? live(candidates.known) ?? live(candidates.server) ?? ids[0] ?? null;
}

export interface NavTab {
  href: string;
  label: string;
  /**
   * Pages that belong to this tab though their address isn't under it: a list's detail page that
   * takes its subject in the query (`/gsc/query?q=` under Queries). The tab is lit on them and the
   * breadcrumb leads back through it.
   */
  also?: readonly string[];
}

interface NavModule {
  href: string;
  label: string;
  icon: NavIconKey;
  /** Works without a project, so it's all that shows before the first one exists. */
  noProject?: true;
  /** The plan module the row's lock asks about (`rules.planIncludes`). None: the row is never locked. */
  module?: string;
  /** The page has a part every plan gets, so its row never carries the plan's lock. */
  partOnEveryPlan?: true;
  /**
   * The row's pages, as the tab row on them shows them, first tab first. The module's own code reads
   * this list for its tabs (`moduleTabs`), so the sidebar, the tabs and Cmd+K can't disagree.
   */
  tabs?: readonly NavTab[];
}

/**
 * The modules by the question they answer. One table: the sidebar lists the rows, each module's
 * tab row is its `tabs`, and Cmd+K offers both. A module's own pages stay as tabs on the page,
 * because some of them need the domain or keyword it's looking at.
 */
const GROUPS: readonly { label: string; modules: readonly NavModule[] }[] = [
  {
    label: "Site health",
    modules: [
      {
        href: "/audit",
        label: "Site audit",
        icon: "audit",
        module: "audit",
        tabs: [
          { href: "/audit", label: "Overview" },
          { href: "/audit/issues", label: "Issues" },
          { href: "/audit/pages", label: "Pages" },
          { href: "/audit/compare", label: "Compare crawls" },
          { href: "/audit/access", label: "Crawler access" },
          { href: "/audit/speed", label: "Speed" },
          // Last: where a crawl is started and scheduled, not a reading of one.
          { href: "/audit/crawls", label: "Crawls" },
        ],
      },
      {
        href: "/fixes",
        label: "Fixes",
        icon: "fixes",
        module: "fixes",
        // One tab per state a fix is in, in the words its badge uses (src/modules/fixes/brief.ts, FIX_TABS).
        tabs: [
          { href: "/fixes", label: "To fix" },
          { href: "/fixes/checking", label: "Being checked" },
          { href: "/fixes/done", label: "Done" },
          { href: "/fixes/dismissed", label: "Dismissed" },
          // Changes made without a fix on the list.
          { href: "/fixes/changes", label: "Logged changes" },
        ],
      },
      {
        href: "/indexing",
        label: "Indexing",
        icon: "indexing",
        // Read from Search Console, so it is on whatever plan Search Console is.
        module: "google",
        tabs: [
          { href: "/indexing", label: "Not indexed" },
          { href: "/indexing/inspect", label: "URL inspection" },
          { href: "/indexing/sitemaps", label: "Sitemaps" },
          // Last: it is the one that isn't about Google.
          { href: "/indexing/indexnow", label: "IndexNow" },
        ],
      },
    ],
  },
  {
    label: "Rankings",
    modules: [
      {
        href: "/rank",
        label: "Rankings",
        icon: "rank",
        module: "rank",
        tabs: [
          { href: "/rank", label: "Keywords" },
          { href: "/rank/competitors", label: "Against competitors" },
          { href: "/rank/pages", label: "Pages" },
          { href: "/rank/competing-pages", label: "Competing pages" },
          { href: "/rank/checks", label: "Checks" },
          { href: "/rank/settings", label: "Settings" },
        ],
      },
      {
        href: "/keywords",
        label: "Keyword research",
        icon: "keywords",
        noProject: true,
        module: "keywords",
        tabs: [
          { href: "/keywords", label: "Lookup" },
          { href: "/keywords/ideas", label: "Ideas" },
          { href: "/keywords/lists", label: "Saved lists" },
        ],
      },
      { href: "/local", label: "Local SEO", icon: "local", module: "local" },
    ],
  },
  {
    label: "Search performance",
    modules: [
      {
        href: "/gsc",
        label: "Search Console",
        icon: "gsc",
        module: "google",
        tabs: [
          { href: "/gsc", label: "Performance" },
          { href: "/gsc/queries", label: "Queries", also: ["/gsc/query"] },
          { href: "/gsc/pages", label: "Pages", also: ["/gsc/page"] },
          { href: "/gsc/opportunities", label: "Opportunities" },
          { href: "/gsc/countries-devices", label: "Countries & devices" },
        ],
      },
      {
        href: "/analytics",
        label: "Analytics",
        icon: "ga4",
        module: "ga4",
        tabs: [
          { href: "/analytics", label: "Organic sessions" },
          // Which of the four sources the project reads; their cards are in the project's settings.
          { href: "/analytics/sources", label: "Sources" },
        ],
      },
    ],
  },
  {
    label: "AI",
    modules: [
      {
        href: "/ai",
        label: "AI visibility",
        icon: "ai",
        module: "ai",
        // A plan without tracked prompts still sees Search Console's AI figures on this page.
        partOnEveryPlan: true,
        tabs: [
          { href: "/ai", label: "Overview" },
          { href: "/ai/actions", label: "Actions" },
          { href: "/ai/prompts", label: "Prompts" },
          { href: "/ai/sources", label: "Sources" },
          { href: "/ai/brands", label: "Brands" },
        ],
      },
      // Search Console's AI Overview and AI Mode figures are on every plan; the weekly checks beside them aren't.
      { href: "/ai/google", label: "Google AI", icon: "googleAi", module: "ai", partOnEveryPlan: true },
    ],
  },
  {
    label: "Competitors",
    modules: [
      {
        href: "/competitors",
        label: "Competitors",
        icon: "competitors",
        tabs: [
          { href: "/competitors", label: "Your competitors" },
          { href: "/competitors/teardowns", label: "Teardowns" },
        ],
      },
      {
        href: "/domains",
        label: "Domain research",
        icon: "domains",
        noProject: true,
        module: "domains",
        tabs: [
          { href: "/domains", label: "Overview" },
          { href: "/domains/keywords", label: "Keywords" },
          { href: "/domains/pages", label: "Top pages" },
          // Sites that rank for the same keywords. The project's own competitor list is /competitors.
          { href: "/domains/competitors", label: "Similar sites" },
          { href: "/domains/gap", label: "Keyword gap" },
        ],
      },
      {
        href: "/backlinks",
        label: "Backlinks",
        icon: "backlinks",
        module: "backlinks",
        tabs: [
          { href: "/backlinks", label: "Overview" },
          { href: "/backlinks/referring-domains", label: "Referring domains" },
          { href: "/backlinks/links", label: "Links" },
          // What a site's links point at. Until it had a tab it was a view of Links (`?view=page`), which redirects here.
          { href: "/backlinks/pages", label: "Most-linked pages" },
          { href: "/backlinks/anchors", label: "Link text" },
          { href: "/backlinks/gap", label: "Link gap" },
          { href: "/backlinks/review", label: "Link review" },
        ],
      },
    ],
  },
  {
    label: "Content",
    modules: [
      // Each keeps the plan mark of the module it was a page of: a brief is keyword research, a refresh is a fix.
      { href: "/content/briefs", label: "Content briefs", icon: "briefs", module: "keywords" },
      { href: "/content/refresh", label: "Page refresh", icon: "refresh", module: "fixes" },
    ],
  },
];

const MODULES: readonly NavModule[] = GROUPS.flatMap((g) => g.modules);

/** A module's tab row, by the path of its sidebar row. A module without one has no tabs. */
export function moduleTabs(href: string): NavTab[] {
  return [...(MODULES.find((m) => m.href === href)?.tabs ?? [])];
}

/**
 * The plan modules the sidebar lists (`module`, the ids `rules.planIncludes` takes), so the shell can
 * ask the plan about each one on the server and send the answer with the rest of its data.
 */
export const NAV_MODULES: readonly string[] = [...new Set(MODULES.flatMap((m) => (m.module ? [m.module] : [])))];

/**
 * The module a path belongs to: the row with the longest path that holds it, so /ai/google is
 * Google AI's and never AI visibility's. Whole segments only.
 */
function moduleOf(pathname: string): NavModule | null {
  let best: NavModule | null = null;
  for (const m of MODULES) if (under(m.href, pathname) && (!best || m.href.length > best.href.length)) best = m;
  return best;
}

/**
 * The project a page is about, or null for a page about the account or the whole workspace. A
 * /projects/<id> URL is about the project it names, and only if that one is live. Home is a project's
 * Overview only when there's one project. Research that works without a project isn't about one.
 */
export function pageProjectId(pathname: string, ids: readonly number[], currentId: number | null): number | null {
  const named = pathProject(pathname);
  if (named != null) return ids.includes(Number(named)) ? Number(named) : null;
  if (pathname === "/") return ids.length === 1 ? currentId : null;
  const m = moduleOf(pathname);
  return m && !m.noProject ? currentId : null;
}

export interface Crumb {
  label: string;
  /** Absent on the page itself: the last crumb is where you are. */
  href?: string;
}

/**
 * Where a page sits: its project, its sidebar row and its tab, each a link unless it is the page
 * itself. A page two levels down (a keyword, a prompt, a brief) ends on the list it belongs to, as a
 * link back. Empty where the trail would say nothing the title doesn't: All projects, the account's
 * pages, and research that needs no project. Pure.
 */
export function breadcrumbs(pathname: string, project: { id: number; name: string } | null): Crumb[] {
  const named = pathProject(pathname);
  if (named != null) {
    if (!project || String(project.id) !== named) return [];
    const home = `/projects/${project.id}`;
    if (pathname === home) return [{ label: project.name }];
    const rest = pathname.slice(home.length);
    if (rest === "/settings") return [{ label: project.name, href: home }, { label: "Settings" }];
    if (rest === "/settings/connections") return [{ label: project.name, href: home }, { label: "Settings", href: `${home}/settings` }, { label: "Connections" }];
    if (rest === "/setup") return [{ label: project.name, href: home }, { label: "Settings", href: `${home}/settings` }, { label: "Guided setup" }];
    if (rest === "/alerts" || rest.startsWith("/alerts/")) return [{ label: project.name, href: home }, { label: "Alerts" }];
    return [];
  }
  const m = moduleOf(pathname);
  if (!m) return [];
  const trail: Crumb[] = [];
  if (!m.noProject && project) trail.push({ label: project.name, href: `/projects/${project.id}` });
  // The tab the page is, or is under. The first tab is the row's own page, so it adds nothing.
  const tab = (m.tabs ?? []).filter((t) => t.href !== m.href && (under(t.href, pathname) || (t.also ?? []).some((a) => under(a, pathname)))).sort((a, b) => b.href.length - a.href.length)[0];
  trail.push(pathname === m.href ? { label: m.label } : { label: m.label, href: m.href });
  if (tab) trail.push(pathname === tab.href ? { label: tab.label } : { label: tab.label, href: tab.href });
  // A row with no project and no tab under it is only its own title again.
  return trail.length === 1 && !trail[0].href ? [] : trail;
}

/** The mark a module's row carries, or null: the plan includes it, part of it is on every plan, or this copy has no plans to name. */
const badgeFor = (module: string | undefined, notIncluded: readonly string[], partOnEveryPlan?: true) =>
  module && !partOnEveryPlan && notIncluded.includes(module) && rules.notIncludedLabel ? rules.notIncludedLabel : null;

/** `notIncluded`: the `NAV_MODULES` the workspace's plan leaves out, each marked with `rules.notIncludedLabel`. */
export function appNav({ count, currentId, pathname, notIncluded = [] }: { count: number | null; currentId: number | null; pathname: string; notIncluded?: readonly string[] }): NavGroup[] {
  const id = currentId == null ? null : String(currentId);
  const named = pathProject(pathname);
  const onProjectPage = named != null && named === id;
  const hasProject = count !== 0;
  const overview = id ? `/projects/${id}` : "/";
  const settings = id ? `/projects/${id}/settings` : "/";
  const alerts = id ? `/projects/${id}/alerts` : "/";

  const top: NavItem[] = [];
  if (count != null && count >= 2) {
    const onThatList = pathname === "/" || pathname === "/projects" || pathname === "/projects/new";
    // An archived project's settings names no live project, so it stays with the list it's reached from.
    top.push({ href: "/", label: "All projects", icon: "all", active: onThatList || (named != null && !onProjectPage) });
  }
  if (hasProject) top.push({ href: overview, label: "Overview", icon: "overview", active: id != null && (pathname === overview || (count === 1 && pathname === "/")) });

  const lit = moduleOf(pathname);
  const modules: NavGroup[] = GROUPS.map((g) => ({
    label: g.label,
    items: g.modules
      .filter((m) => hasProject || m.noProject)
      .map((m) => {
        const badge = badgeFor(m.module, notIncluded, m.partOnEveryPlan);
        return { href: m.href, label: m.label, icon: m.icon, active: m === lit, ...(badge ? { badge } : {}) };
      }),
  })).filter((g) => g.items.length);

  // Guided setup is one of the project's settings, so its row is lit there too.
  const onSettings = id != null && (under(settings, pathname) || pathname === `${overview}/setup`);
  return [
    ...(top.length ? [{ items: top }] : []),
    ...modules,
    {
      items: [
        ...(hasProject ? [{ href: alerts, label: "Alerts", icon: "alerts" as const, active: id != null && under(alerts, pathname) }] : []),
        // Agents need no project: a key works for the whole workspace.
        { href: "/agents", label: "Agents", icon: "mcp" as const, active: under("/agents", pathname) },
        ...(hasProject ? [{ href: settings, label: "Settings", icon: "settings" as const, active: onSettings }] : []),
      ],
    },
  ];
}

const CORE_ADMIN: readonly AdminLink[] = [
  { href: "/admin", label: "Overview", icon: "overview" },
  { href: "/admin/workspaces", label: "Workspaces", icon: "workspaces" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/health", label: "Health", icon: "health" },
  { href: "/admin/spend", label: "Spend", icon: "spend" },
];

/** Core's Admin pages with any extra ones (`@/admin-extra`) placed after the page each names. */
export function withAdminExtra(core: readonly AdminLink[], extra: readonly AdminLink[]): AdminLink[] {
  const out = [...core];
  for (const e of extra) {
    const at = e.after ? out.findIndex((l) => l.href === e.after) : -1;
    out.splice(at === -1 ? out.length : at + 1, 0, e);
  }
  return out.map(({ href, label, icon }) => ({ href, label, icon }));
}

const ADMIN = withAdminExtra(CORE_ADMIN, adminExtra);

export function adminNav(pathname: string): NavGroup[] {
  return [{ items: ADMIN.map((m) => ({ ...m, active: m.href === "/admin" ? pathname === "/admin" : under(m.href, pathname) })) }];
}

export interface PaletteEntry {
  href: string;
  label: string;
  /** Extra words it answers to, and the muted second part of the row. */
  hint?: string;
}

export interface PaletteGroup {
  label: string;
  entries: PaletteEntry[];
}

/**
 * Every page Cmd+K can open: each sidebar row, then its other tabs under its name. Plain paths only:
 * `run` spends on arrival, so it can never appear here. Built from the sidebar's own table, so a
 * page added there is offered here (nav-model.test.ts checks the list against the route folders).
 */
const MODULE_PAGES: PaletteEntry[] = MODULES.flatMap((m) => [{ href: m.href, label: m.label }, ...(m.tabs ?? []).filter((t) => t.href !== m.href).map((t) => ({ href: t.href, label: t.label, hint: m.label }))]);

const PAGES: PaletteEntry[] = [
  ...MODULE_PAGES,
  { href: "/content/briefs/new", label: "New content brief", hint: "Content briefs" },
  { href: "/", label: "All projects" },
  { href: "/projects/new", label: "New project" },
  { href: "/agents", label: "Agents", hint: "MCP, API keys" },
  { href: "/settings", label: "Workspace settings" },
  ...(rules.plansHref ? [{ href: rules.plansHref, label: "Billing" }] : []),
  { href: "/docs", label: "Docs" },
];

/** Every plain path Cmd+K offers, for the test that holds it to the route folders. */
export const PALETTE_PATHS: readonly string[] = PAGES.map((p) => p.href);

/** The docs pages about a hosted service's plans and credits, which a copy without plans doesn't offer. */
const PLAN_DOCS: ReadonlySet<string> = new Set(["getting-started/credits-and-limits", "account/billing"]);

/** Every docs page, under its sidebar label in the docs (src/lib/docs.ts), so searching a module's name finds its docs too. */
const DOCS_PAGES: PaletteEntry[] = DOCS_ORDER.filter((p) => rules.hasPlans || !PLAN_DOCS.has(p.slug)).map((p) => ({ href: docsPath(p.slug), label: p.label, hint: "Docs" }));

/** The modules about one project, in the sidebar's order. */
const PROJECT_MODULES: PaletteEntry[] = MODULES.filter((m) => !m.noProject).map(({ href, label }) => ({ href, label }));

/**
 * `currentId` puts the project in hand first: the pages the sidebar and Settings reach for it, so
 * a long list of projects can't push them below the fold. Before the data arrives there is none.
 */
export function appPalette({ projects, owner, currentId = null }: { projects: readonly { id: number; name: string; domain: string }[]; owner: boolean; currentId?: number | null }): PaletteGroup[] {
  const groups: PaletteGroup[] = [];
  const current = projects.find((p) => p.id === currentId);
  if (current) {
    groups.push({
      label: "This project",
      entries: [
        { href: `/projects/${current.id}`, label: "Overview", hint: current.name },
        ...PROJECT_MODULES,
        // The hint is what the sidebar and the page call it, so searching those words finds it.
        { href: `/projects/${current.id}/settings`, label: `${current.name} settings`, hint: "Project settings" },
        { href: `/projects/${current.id}/setup`, label: "Guided setup", hint: current.name },
        { href: `/projects/${current.id}/alerts`, label: "Alerts", hint: current.name },
      ],
    });
  }
  if (projects.length) groups.push({ label: "Projects", entries: projects.map((p) => ({ href: `/projects/${p.id}`, label: p.name, hint: p.domain === p.name ? undefined : p.domain })) });
  // All projects is the home of a workspace with several; with one or none, / is that project or the first step.
  const all = projects.length >= 2 ? PAGES : PAGES.filter((p) => p.href !== "/");
  const pages = current ? all.filter((p) => !PROJECT_MODULES.some((m) => m.href === p.href)) : all;
  groups.push({ label: "Pages", entries: owner ? [...pages, { href: "/admin", label: "Admin" }] : pages });
  groups.push({ label: "Docs", entries: DOCS_PAGES });
  return groups;
}

export function adminPalette(): PaletteGroup[] {
  return [{ label: "Admin", entries: [...ADMIN.map(({ href, label }) => ({ href, label })), { href: "/", label: "Open the app" }] }];
}

/** Case-insensitive, every word must match somewhere in the label or hint, so "search pages" finds Pages under Search Console. */
export function filterPalette(groups: readonly PaletteGroup[], query: string): PaletteGroup[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...groups];
  return groups
    .map((g) => ({ ...g, entries: g.entries.filter((e) => words.every((w) => `${e.label} ${e.hint ?? ""}`.toLowerCase().includes(w))) }))
    .filter((g) => g.entries.length);
}
