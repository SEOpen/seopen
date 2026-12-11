import { Fragment, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * Where a page's numbers come from and how fresh they are, on one quiet line under the title and
 * tabs: "Search Console · Data to Nov 6 · Syncs daily at 07:00 ET". The page's description says
 * what the page is; this says what state its data is in. Parts that are empty are left out, and
 * with none the line isn't drawn.
 */
export function StatusLine({ items, className }: { items: readonly (ReactNode | null | undefined | false)[]; className?: string }) {
  const shown = items.filter((i) => i != null && i !== false && i !== "");
  if (!shown.length) return null;
  return (
    <p data-status-line className={cn("mb-4 text-xs text-muted [overflow-wrap:anywhere]", className)}>
      {shown.map((item, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden> · </span>}
          {item}
        </Fragment>
      ))}
    </p>
  );
}
