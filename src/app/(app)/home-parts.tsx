import { ArrowRight, CircleCheck } from "lucide-react";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import type { RunReading, ScheduleReading } from "@/lib/activity";
import { cn } from "@/lib/utils";
import type { AttentionItem } from "./attention";

/** The project home's own parts, apart from its loaders, so the card preview (/dev/cards) can draw each state from fixtures. */

const linkFocus = "rounded-sm focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";
const inlineLink = cn("underline-offset-3 hover:underline", linkFocus);

/** What each first check brings when it finishes, so a new project's home says what to expect, not only that work is under way. */
const LANDS: readonly { id: string; text: string }[] = [
  { id: "audit", text: "your health score and the issues worth fixing, on Site audit and Fixes" },
  { id: "rank", text: "where each tracked keyword ranks on Google, on Rankings" },
  { id: "ai", text: "which AI assistants name you and cite you, on AI visibility" },
  { id: "local", text: "where your listing ranks across the map, on Local SEO" },
  { id: "sync", text: "your clicks, impressions and queries, on Search Console and Analytics" },
];

/** On a new project: what the checks now running will show, in the order they are listed above. */
export function FirstResults({ runs }: { runs: readonly RunReading[] }) {
  const lands = LANDS.filter((l) => runs.some((r) => r.id === l.id || r.id.startsWith(`${l.id}:`)));
  if (!lands.length) return null;
  return (
    <div className="mt-4 max-w-[69ch] text-sm text-secondary">
      <p className="font-medium text-fg">When they finish, this page fills in on its own:</p>
      <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-5">
        {lands.map((l) => (
          <li key={l.id}>{l.text}</li>
        ))}
      </ul>
    </div>
  );
}

/** What runs on its own, a row each: its name, when it last brought data in, and when it runs next. */
export function ScheduleList({ rows }: { rows: readonly ScheduleReading[] }) {
  return (
    <details className="group mt-4">
      <summary className={cn("flex min-h-6 cursor-pointer list-none items-center gap-1 text-xs font-medium text-accent [&::-webkit-details-marker]:hidden", linkFocus)}>
        <ArrowRight aria-hidden className="size-3.5 transition-transform duration-[120ms] ease-instrument group-open:rotate-90" strokeWidth={1.5} />
        What runs on its own, and when
      </summary>
      <ul className="mt-2 max-w-3xl divide-y divide-line-soft border-y border-line-soft text-sm">
        {rows.map((r) => (
          <li key={r.id} className="grid grid-cols-1 gap-x-4 gap-y-0.5 py-2 @2xl/main:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_minmax(0,1.4fr)]">
            <Link href={r.href} className={cn("self-start font-medium", inlineLink)}>
              {r.label}
            </Link>
            <span className="text-secondary">{r.last ?? "Runs quietly, with no record to show"}</span>
            <span className={cn(r.on ? "text-secondary" : "text-muted")}>{r.on ? `Next: ${r.next}` : r.next}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** The short list of what needs attention: a title, one line of why, and one action each. */
export function AttentionList({ items, more }: { items: readonly AttentionItem[]; more: readonly { label: string; href: string }[] }) {
  return (
    <>
      <ul className="divide-y divide-line-soft border-y border-line-soft">
        {items.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 py-2.5">
            <div className="min-w-0 flex-[1_1_20rem]">
              <p className="flex items-center gap-2 text-sm font-medium [overflow-wrap:anywhere]">
                {/* A dot beside the words, never colour alone. */}
                {item.tone === "bad" && <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-bad" />}
                {item.title}
              </p>
              {item.detail && <p className="mt-0.5 line-clamp-2 text-xs text-secondary">{item.detail}</p>}
            </div>
            <ButtonLink href={item.href} prefetch={false} variant="secondary" size="sm" className="shrink-0" aria-label={`${item.action}: ${item.title}`}>
              {item.action}
            </ButtonLink>
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {more.map((m) => (
            <Link key={m.href} href={m.href} prefetch={false} className={cn("inline-flex min-h-6 items-center gap-1 font-medium text-accent", inlineLink)}>
              {m.label}
              <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
            </Link>
          ))}
        </p>
      )}
    </>
  );
}


/**
 * What needs attention, inside a panel: every row is its own way in, with the one next step named at its
 * right. The title carries the row; the reason under it is two quiet lines at most.
 */
export function AttentionRows({ items, more }: { items: readonly AttentionItem[]; more: readonly { label: string; href: string }[] }) {
  if (!items.length) {
    return (
      <p className="flex items-center gap-2 px-5 pb-5 text-sm text-secondary">
        <CircleCheck aria-hidden className="size-4 shrink-0 text-muted" strokeWidth={1.5} />
        Nothing needs attention right now.
      </p>
    );
  }
  return (
    <>
      <ul className="divide-y divide-line-soft border-t border-line-soft">
        {items.map((item) => (
          <li key={item.id}>
            <Link href={item.href} prefetch={false} className={cn("group flex items-start gap-3 px-5 py-3 transition-colors duration-[120ms] ease-instrument hover:bg-fg/[0.035] focus-visible:outline-1 focus-visible:-outline-offset-1 focus-visible:outline-accent")}>
              {/* A dot beside the words, never colour alone: red is a failure, the quiet one is work to do. */}
              <span aria-hidden className={cn("mt-[7px] size-1.5 shrink-0 rounded-full", item.tone === "bad" ? "bg-bad" : "bg-line-strong")} />
              {/* A title may take two lines, so a page path at its end is never cut; the detail keeps to one. The action sits on the title's line, so the detail has the row's whole width. */}
              <span className="min-w-0 flex-1">
                <span className="flex items-start gap-3">
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm font-medium [overflow-wrap:anywhere]">{item.title}</span>
                  <span className="mt-px inline-flex min-h-5 shrink-0 items-center gap-1 text-xs font-medium text-accent">
                    {item.action}
                    <ArrowRight aria-hidden className="size-3.5 transition-transform duration-[120ms] ease-instrument group-hover:translate-x-0.5 motion-reduce:transition-none" strokeWidth={1.5} />
                  </span>
                </span>
                {item.detail && <span className="mt-0.5 line-clamp-1 text-xs text-muted">{item.detail}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {more.length > 0 && (
        <p className="mt-auto flex flex-wrap gap-x-4 gap-y-1 border-t border-line-soft px-5 py-2.5 text-xs">
          {more.map((m) => (
            <Link key={m.href} href={m.href} prefetch={false} className={cn("inline-flex min-h-6 items-center gap-1 font-medium text-secondary hover:text-fg", linkFocus)}>
              {m.label}
              <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
            </Link>
          ))}
        </p>
      )}
    </>
  );
}
