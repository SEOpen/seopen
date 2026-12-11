import Link from "next/link";
import { ResearchStart, type StartRow } from "@/components/ui/research-start";
import { listCompetitors } from "@/lib/projects";
import { href } from "@/modules/keywords/market";
import type { DomainContext } from "../context";

/** How many one-press rows the start of a page offers: the project's site, then its competitors. */
const MAX_ROWS = 8;

/**
 * The project's own site and its competitors as start rows, for any page with a domain box (Domain
 * research, Backlinks). `to` builds the address that puts a domain in that page's box, and must never
 * carry `run`. `current` is the domain already in the box, which isn't a way forward.
 */
export function siteRows(ownDomain: string, competitors: readonly string[], current: string | null, to: (domain: string) => string): StartRow[] {
  return [{ label: ownDomain, sub: "Your site", href: to(ownDomain) }, ...competitors.map((d) => ({ label: d, sub: "Competitor", href: to(d) }))].filter((r) => r.label !== current).slice(0, MAX_ROWS);
}

/**
 * A domain research page before its lookup has run: what the lookup shows, and the project's own site
 * and its competitors as one press each. A row only puts the domain in the box: the page it opens
 * shows the price, and nothing is spent until Run is pressed. The competitor list is a database read.
 */
export async function DomainStart({ c, path, shows }: { c: DomainContext; path: string; shows: readonly string[] }) {
  const competitors = c.scope ? await listCompetitors(c.scope) : [];
  const rows = c.project ? siteRows(c.project.domain, competitors, c.q, (domain) => href(path, { q: domain, loc: c.m.locationCode })) : undefined;
  return (
    <>
      <ResearchStart shows={shows} sites={rows} sitesEmpty="No competitors on this project's list yet." />
      {c.project && (
        <p className="mt-4 text-xs text-muted">
          {competitors.length > 0 ? "The competitors come from this project's list. " : ""}
          <Link href="/competitors" className="text-accent underline-offset-3 hover:underline">
            {competitors.length > 0 ? "Edit your competitors" : "Add competitors"}
          </Link>
        </p>
      )}
    </>
  );
}
