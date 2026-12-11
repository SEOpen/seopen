import Link from "next/link";
import type { ReactNode } from "react";
import { formatNumber } from "@/lib/format";

/**
 * Where the competitors in a comparison came from, for Keyword gap and Link gap. With nothing typed,
 * the project's list stands in: it is read in alphabetical order and cut at `max`, which nothing on
 * the page said. Typed domains are used for the one comparison and never saved. Either way the list
 * itself is kept on Competitors. `children` follows the link, for a page's own way on.
 */
export function CompetitorSource({ fromList, listed, max, children }: { fromList: boolean; /** How many competitors the project's list holds. */ listed: number; max: number; children?: ReactNode }) {
  return (
    <p className="mb-4 max-w-[69ch] text-sm text-secondary">
      {fromList
        ? listed > max
          ? `These are the first ${max} of the ${formatNumber(listed)} competitors on your list, in alphabetical order, because one comparison takes up to ${max}.`
          : "These are the competitors on your list."
        : "These competitors were typed for this comparison. They are not saved to your list."}{" "}
      <Link href="/competitors" className="text-accent underline-offset-3 hover:underline">
        {fromList ? "Edit your competitors" : "Your competitors"}
      </Link>
      {children}
    </p>
  );
}
