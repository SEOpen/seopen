import { ArrowRight } from "lucide-react";
import Link from "next/link";

export interface StartRow {
  /** What the row opens: a domain, a keyword. */
  label: string;
  /** One quiet line beside it: "Your site", "Competitor", "Looked up Nov 6". */
  sub?: string;
  /** Opens the page with the box filled in. It must never start a paid lookup on arrival. */
  href: string;
}

/** A start row fills the box in and stops there: the price shows and the person presses. `?run=1` would spend on arrival. */
export function startHref(href: string): string {
  if (/[?&]run=/.test(href)) throw new Error(`A research start row must not carry run: ${href}`);
  return href;
}

function Rows({ title, rows, empty }: { title: string; rows: readonly StartRow[]; empty?: string }) {
  return (
    <div className="panel min-w-0 px-5 pt-4 pb-5">
      <h2 className="text-[15px] font-medium">{title}</h2>
      {rows.length ? (
        <ul className="mt-2 divide-y divide-line-soft border-t border-line-soft">
          {rows.map((r) => (
            <li key={`${r.href}|${r.label}`}>
              <Link
                href={startHref(r.href)}
                className="group flex min-h-10 items-center justify-between gap-4 py-2 text-sm focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                <span className="min-w-0 truncate text-fg underline-offset-3 group-hover:underline">{r.label}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                  {r.sub}
                  <ArrowRight aria-hidden className="size-3.5" strokeWidth={1.5} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        empty && <p className="mt-2 text-sm text-secondary">{empty}</p>
      )}
    </div>
  );
}

/**
 * A research page before a lookup has run: what a lookup shows, in a few lines, and the lookups
 * someone is most likely to want as one press each (their own site and competitors, then what they
 * looked up recently). A row only fills the box in; the price still shows and nothing is spent
 * until the person presses the page's own button.
 */
export function ResearchStart({
  shows,
  showsTitle = "What a lookup shows",
  sites,
  sitesTitle = "Your site and competitors",
  sitesEmpty,
  recent,
  recentTitle = "Recent lookups",
}: {
  shows: readonly string[];
  showsTitle?: string;
  sites?: readonly StartRow[];
  sitesTitle?: string;
  /** What to say when the project has nothing to offer here, with where to add it. */
  sitesEmpty?: string;
  recent?: readonly StartRow[];
  recentTitle?: string;
}) {
  return (
    <div className="mt-6 grid gap-4 @3xl/main:grid-cols-2">
      <div className="panel min-w-0 px-5 pt-4 pb-5">
        <h2 className="text-[15px] font-medium">{showsTitle}</h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-sm text-secondary">
          {shows.map((line) => (
            <li key={line} className="grid grid-cols-[8px_minmax(0,1fr)] gap-3">
              <span aria-hidden className="mt-2 size-1 rounded-full bg-muted" />
              {line}
            </li>
          ))}
        </ul>
      </div>
      {sites && <Rows title={sitesTitle} rows={sites} empty={sitesEmpty} />}
      {recent && recent.length > 0 && <Rows title={recentTitle} rows={recent} />}
    </div>
  );
}
