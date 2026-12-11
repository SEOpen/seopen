import type { FixStatus } from "./queries";

/**
 * The list's tabs, by what each status means: nobody has acted,
 * someone changed it and SEOpen is checking, or it's settled, measured at 28 days or no longer found.
 * Each is its own page (`href`), and the tab row in the sidebar's table uses the same labels.
 */
export const FIX_TABS: { key: string; label: string; href: string; statuses: FixStatus[] }[] = [
  { key: "open", label: "To fix", href: "/fixes", statuses: ["open"] },
  { key: "checking", label: "Being checked", href: "/fixes/checking", statuses: ["applied", "live"] },
  { key: "done", label: "Done", href: "/fixes/done", statuses: ["measured", "resolved"] },
  { key: "dismissed", label: "Dismissed", href: "/fixes/dismissed", statuses: ["dismissed"] },
];

export type FixTabKey = "open" | "checking" | "done" | "dismissed";

/**
 * The one word for each status, wherever the page names it: the chip on a row, the figures on a tab
 * and the sentence above them. A tab holds one or two of these, so the chip says which.
 */
export const STATUS_WORD: Record<FixStatus, { label: string; tone: "neutral" | "good" | "warn"; means: string }> = {
  open: { label: "To fix", tone: "neutral", means: "Found by a site audit or in Search Console, and nobody has marked it as changed." },
  applied: { label: "Waiting to go live", tone: "warn", means: "Marked as changed. SEOpen has not seen the change on the live page yet." },
  live: { label: "Live", tone: "good", means: "The change was seen on the live page, and the page's Search Console numbers are being compared before and after." },
  measured: { label: "Measured", tone: "good", means: "The last before and after result, at 28 days, is in." },
  resolved: { label: "Went away", tone: "good", means: "A later crawl or sync no longer finds the issue, without anyone marking it as changed." },
  dismissed: { label: "Dismissed", tone: "neutral", means: "Set aside by you or your agent. It can be put back." },
};

/** The button on a fix to do. It records a change, which then gets checked: it isn't Done yet. */
export const APPLY_LABEL = "Mark as changed";

/** The figures above the list, each the same fixes as the tab it opens. */
export function fixesFigures(counts: Record<FixStatus, number>, agentCanFix: number): { label: string; value: string; href: string; caption?: string; help?: string }[] {
  const tab = (key: string) => FIX_TABS.find((t) => t.key === key)!;
  const value = (key: string) => tab(key).statuses.reduce((n, s) => n + counts[s], 0).toLocaleString("en-US");
  return [
    { label: tab("open").label, value: value("open"), href: tab("open").href, caption: agentCanFix ? `${agentCanFix.toLocaleString("en-US")} in the code` : undefined, help: STATUS_WORD.open.means },
    { label: tab("checking").label, value: value("checking"), href: tab("checking").href, caption: "Changed, and waiting on the live page or its numbers", help: `${STATUS_WORD.applied.label}: ${STATUS_WORD.applied.means} ${STATUS_WORD.live.label}: ${STATUS_WORD.live.means}` },
    { label: tab("done").label, value: value("done"), href: tab("done").href, caption: "Measured at 28 days, or no longer found", help: `${STATUS_WORD.measured.label}: ${STATUS_WORD.measured.means} ${STATUS_WORD.resolved.label}: ${STATUS_WORD.resolved.means}` },
  ];
}

/** A tab's figures: one for each status it holds, under the word its chip uses. The first tab has `fixesFigures` instead. */
export function tabFigures(key: FixTabKey, counts: Record<FixStatus, number>): { label: string; value: string; help: string }[] {
  const tab = FIX_TABS.find((t) => t.key === key)!;
  return tab.statuses.map((s) => ({ label: STATUS_WORD[s].label, value: counts[s].toLocaleString("en-US"), help: STATUS_WORD[s].means }));
}

const n = (v: number) => v.toLocaleString("en-US");

/**
 * The opening line of a tab other than the first. `latestLine` is the newest measured result, which
 * leads Done as it leads the first tab. Pure.
 */
export function tabSentence(key: Exclude<FixTabKey, "open">, counts: Record<FixStatus, number>, latestLine: string | null): string {
  if (key === "checking") {
    const { applied, live } = counts;
    if (!applied && !live) return "No change is being checked right now.";
    const waiting = applied ? `${n(applied)} ${applied === 1 ? "change is" : "changes are"} waiting to show on the live page` : null;
    const measuring = live ? `${n(live)} ${live === 1 ? "is" : "are"} live and being measured` : null;
    return waiting && measuring ? `${waiting}, and ${measuring}.` : waiting ? `${waiting}.` : `${n(live)} ${live === 1 ? "change is" : "changes are"} live and being measured.`;
  }
  if (key === "done") {
    if (latestLine) return latestLine;
    const { measured, resolved } = counts;
    if (!measured && !resolved) return "No fix is finished yet.";
    const parts = [measured ? `${n(measured)} measured at 28 days` : null, resolved ? `${n(resolved)} no longer found by a later crawl or sync` : null].filter(Boolean);
    return `${parts.join(", and ")}.`;
  }
  return counts.dismissed ? `${n(counts.dismissed)} ${counts.dismissed === 1 ? "fix is" : "fixes are"} dismissed.` : "Nothing is dismissed.";
}

/** Why the list can count fewer than the audit's errors: a pair of similar pages is one fix. */
export function pairsLine(pairs: number): string {
  return pairs === 1 ? "A pair of similar pages counts as one fix." : `${pairs.toLocaleString("en-US")} pairs of similar pages count as one fix each.`;
}

/**
 * The Fixes page's opening line. Pure, so "nothing to do" is a real answer and it's cheap to test.
 * `openPairs` is how many open fixes each stand for a pair of similar pages (`similarPairs`).
 */
export function fixesSentence(domain: string, counts: Record<FixStatus, number>, agentCanFix: number, latestLine: string | null, openPairs = 0): string {
  if (latestLine) return latestLine;
  const open = counts.open;
  const moving = counts.applied + counts.live;
  if (open) {
    const code = agentCanFix === open ? (open === 1 ? " It can be changed in the code." : " All of them can be changed in the code.") : agentCanFix ? ` ${agentCanFix.toLocaleString("en-US")} can be changed in the code.` : "";
    const also = moving ? ` ${moving.toLocaleString("en-US")} ${moving === 1 ? "change is" : "changes are"} being checked.` : "";
    const pairs = openPairs > 0 ? ` ${pairsLine(openPairs)}` : "";
    return `${open.toLocaleString("en-US")} ${open === 1 ? "thing is" : "things are"} worth fixing on ${domain}.${code}${also}${pairs}`;
  }
  if (moving) return `Nothing new to fix on ${domain}, and ${moving.toLocaleString("en-US")} ${moving === 1 ? "change is" : "changes are"} being checked.`;
  if (counts.measured || counts.resolved) return `Nothing to fix on ${domain} right now.`;
  return `Nothing to fix on ${domain} yet. Fixes come from a site audit and from Search Console.`;
}
