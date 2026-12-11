import type { ReactNode } from "react";
import { Summary } from "./disclosure";
import { HashDetails } from "./hash-details";

/**
 * A form that adds to the list a page shows, folded into one row above that list: its name, a line
 * of what it takes, and the form behind it. The numbers keep their place at the top of the page, and
 * the page's header button, a plain `<a href="#id">`, opens the form and goes to it in one press.
 */
export function FoldedForm({ id, title, description, className, children }: { id: string; title: string; description?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <HashDetails id={id} className={className ?? "panel mt-6"}>
      <Summary className="flex-wrap gap-x-3 gap-y-0.5 px-4 py-3">
        <span className="text-[15px] font-medium">{title}</span>
        {description && <span className="basis-full pl-5 text-[13px] text-muted @2xl/main:basis-auto @2xl/main:pl-0">{description}</span>}
      </Summary>
      <div className="border-t border-line-soft p-4">{children}</div>
    </HashDetails>
  );
}
