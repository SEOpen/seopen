import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A titled stretch of a page. It is a panel when what is inside has no surface of its own (a chart, a list,
 * a note), and a bare heading over the content when that content is already a panel (a table, a card), so
 * a box never sits in a box. The rule is in globals.css, on `data-section`.
 */
export function Section({ title, description, actions, className, headingAs: Heading = "h2", children }: { headingAs?: "h2" | "div";  title: string; description?: ReactNode; actions?: ReactNode; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section data-section aria-labelledby={id} className={cn("mt-6", className)}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <Heading id={id} className="text-[15px] font-medium">
            {title}
          </Heading>
          {description && <div className="mt-0.5 text-xs text-muted">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </section>
  );
}
