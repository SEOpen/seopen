/**
 * The Overview's views, kept in its query (`?view=`): the board itself, then one module's numbers on the
 * same page. A view is a closer look, not a second menu: each ends in a link to the module's own page.
 */
export const OVERVIEW_VIEWS = [
  { id: "overview", label: "Overview" },
  { id: "keywords", label: "Keywords" },
] as const;

export type OverviewView = (typeof OVERVIEW_VIEWS)[number]["id"];

/** The view a query asks for. Anything unknown is the board. */
export function parseView(value: string | string[] | undefined): OverviewView {
  const asked = Array.isArray(value) ? value[0] : value;
  return OVERVIEW_VIEWS.find((v) => v.id === asked)?.id ?? "overview";
}

/** The tab row's links. The board has no query, so its address stays the project's own. */
export function viewTabs(projectId: number): { href: string; label: string }[] {
  return OVERVIEW_VIEWS.map((v) => ({ href: v.id === "overview" ? `/projects/${projectId}` : `/projects/${projectId}?view=${v.id}`, label: v.label }));
}

/** Dashboard modules a view shows in full, so the board doesn't repeat their panel. */
export const MODULES_WITH_A_VIEW: ReadonlySet<string> = new Set(["rank"]);
