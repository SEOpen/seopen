import type { CheckFailure } from "@/lib/check-failure";
import { failureLine } from "@/lib/check-failure";

/**
 * What needs attention on a project, as one short list, each with one next action. Pure: the home
 * reads stored rows and hands them in.
 *
 * There is no common score across a failed check, an alert, a crawl error and a fix, so the order
 * is fixed and stated, most urgent kind first:
 *   1. a check that failed or a connection to redo: nothing after it can be trusted until it's fixed
 *   2. urgent alerts: a page with clicks broke, or a search bot is newly blocked
 *   3. more errors in the latest crawl than in the one before it
 *   4. other open alerts, such as a keyword leaving the top 10
 *   5. the fixes worth most, in the order the Fixes page ranks them
 *   6. pages Google hasn't indexed that are ready for an indexing request
 *   7. open AI visibility actions
 *   8. Search Console not connected, which every "what changed" figure leans on
 * Kinds 6 to 8 are one line each, a count with a way to its own list, and always keep their place:
 * the kinds before them share what is left of the cap, so three fixes can't hide that another list
 * has work in it. A kind with more than it shows says how many more.
 *
 * Search Console's Opportunities aren't here: nothing stores that one was handled, so a line for
 * them would never leave the list.
 */
export type AttentionKind = "failed" | "alert" | "errors" | "fix" | "indexing" | "ai" | "setup";

export interface AttentionItem {
  id: string;
  kind: AttentionKind;
  title: string;
  /** One sentence of why, or null when the title says it. */
  detail: string | null;
  /** The one next action: where it goes and what the button says. Never carries `run`. */
  href: string;
  action: string;
  tone?: "bad";
}

export interface AttentionInput {
  failed: readonly { id: string; label: string; failure: CheckFailure }[];
  alerts: { open: readonly { id: number; title: string; detail: string | null; urgent: boolean; href: string }[]; total: number; href: string };
  /** Errors in the latest crawl minus the crawl before it: a net change, not a count of new ones. Null with fewer than two crawls. */
  errorsUp: number | null;
  fixes: { top: readonly { id: number; title: string; path: string; issue: string }[]; total: number };
  /** Pages not indexed that can be sent to Google now (Indexing's "Request indexing" list). Zero when Search Console isn't connected or the plan has no Search Console. */
  toIndex?: number;
  /** AI visibility actions still open. Zero on a plan without AI visibility. */
  aiActions?: number;
  searchConsoleConnected: boolean;
}

/** How many items the home shows before it points at the full lists. */
export const ATTENTION_CAP = 6;
/** How many of one kind lead the list, so alerts or fixes alone can't fill it. */
const PER_KIND = 3;

const plural = (n: number, one: string, many: string) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

export function buildAttention(input: AttentionInput): { items: AttentionItem[]; more: { label: string; href: string }[] } {
  const items: AttentionItem[] = [];
  for (const f of input.failed) {
    items.push({ id: `failed:${f.id}`, kind: "failed", title: f.label, detail: failureLine(f.failure), href: f.failure.next.href, action: f.failure.kind === "reconnect" ? "Reconnect" : "View", tone: f.failure.stuck ? undefined : "bad" });
  }
  const alert = (a: AttentionInput["alerts"]["open"][number]): AttentionItem => ({ id: `alert:${a.id}`, kind: "alert", title: a.title, detail: a.detail, href: a.href, action: "Open", ...(a.urgent ? { tone: "bad" as const } : {}) });
  const urgent = input.alerts.open.filter((a) => a.urgent).slice(0, PER_KIND);
  items.push(...urgent.map(alert));
  if (input.errorsUp != null && input.errorsUp > 0) {
    items.push({ id: "errors", kind: "errors", title: `Errors are up ${input.errorsUp.toLocaleString("en-US")} since the previous crawl`, detail: "Compare the two crawls to see which checks got worse.", href: "/audit/compare", action: "Compare" });
  }
  const calm = input.alerts.open.filter((a) => !a.urgent).slice(0, PER_KIND);
  items.push(...calm.map(alert));
  const fixes = input.fixes.top.slice(0, PER_KIND);
  items.push(...fixes.map((f): AttentionItem => ({ id: `fix:${f.id}`, kind: "fix", title: `${f.title}: ${f.path}`, detail: f.issue, href: "/fixes", action: "Fix" })));
  // One line per other list with work in it. They keep their place whatever came before.
  const lists: AttentionItem[] = [];
  const toIndex = input.toIndex ?? 0;
  if (toIndex > 0) {
    lists.push({ id: "indexing", kind: "indexing", title: `${plural(toIndex, "page is", "pages are")} ready for an indexing request`, detail: "Google knows about them and hasn't indexed them. You ask in Search Console, a few a day.", href: "/indexing", action: "Review" });
  }
  const aiActions = input.aiActions ?? 0;
  if (aiActions > 0) {
    lists.push({ id: "ai", kind: "ai", title: `${plural(aiActions, "AI visibility action is", "AI visibility actions are")} open`, detail: "Things to write or places to be mentioned, for the prompts where AI answers don't name you.", href: "/ai/actions", action: "Review" });
  }
  if (!input.searchConsoleConnected) {
    lists.push({ id: "setup:gsc", kind: "setup", title: "Search Console isn't connected", detail: "Clicks, impressions and what a fix did all come from it.", href: "/gsc", action: "Connect" });
  }

  const shown = [...items.slice(0, Math.max(0, ATTENTION_CAP - lists.length)), ...lists];
  const shownOf = (kind: AttentionKind) => shown.filter((i) => i.kind === kind).length;
  const more: { label: string; href: string }[] = [];
  const moreAlerts = input.alerts.total - shownOf("alert");
  if (moreAlerts > 0) more.push({ label: `${plural(moreAlerts, "more open alert", "more open alerts")}`, href: input.alerts.href });
  const moreFixes = input.fixes.total - shownOf("fix");
  if (moreFixes > 0) more.push({ label: `${plural(moreFixes, "more thing to fix", "more things to fix")}`, href: "/fixes" });
  return { items: shown, more };
}
