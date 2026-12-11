import { ChevronRight, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useId, type ReactNode } from "react";
import { projectIdFromPath } from "@/lib/project-cookie";
import { cn } from "@/lib/utils";

const linkFocus = "rounded-sm focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent";

/**
 * One block of a dashboard: a surface with a head (an icon, what it is, what it covers, one way in) and a
 * body. A page of these is a board: each panel is one source, and a reader finds a number by its panel
 * before reading a word. `flush` leaves the body's padding to the content, for a list or a ruled row
 * of figures that runs edge to edge. It is a container, so what is inside lays out by the panel's own
 * width, not the window's.
 */
export function Panel({
  title,
  icon: Icon,
  meta,
  href,
  hrefLabel = "Open",
  actions,
  flush = false,
  headingAs: Heading = "h2",
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode;
  icon?: LucideIcon;
  /** What the numbers cover, quiet, beside the title: "28 days to Dec 9". */
  meta?: ReactNode;
  /** The panel's own page, as a quiet link at the right of the head. */
  href?: string;
  hrefLabel?: string;
  /** Controls at the right of the head, before the link. */
  actions?: ReactNode;
  flush?: boolean;
  headingAs?: "h2" | "h3" | "div";
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("panel @container flex min-w-0 flex-col", className)}>
      {title && (
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 px-5 pt-4">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <Heading id={id} className="flex items-center gap-2 text-[15px] leading-6 font-medium">
              {Icon && <Icon aria-hidden className="size-4 shrink-0 text-muted" strokeWidth={1.5} />}
              {title}
            </Heading>
            {meta && <p className="text-xs text-muted [overflow-wrap:anywhere]">{meta}</p>}
          </div>
          {(actions || href) && (
            <div className="flex shrink-0 items-center gap-3">
              {actions}
              {href && <PanelLink href={href}>{hrefLabel}</PanelLink>}
            </div>
          )}
        </header>
      )}
      <div className={cn("flex min-w-0 flex-1 flex-col", !flush && "px-5 pb-5", title && (flush ? "pt-3" : "pt-4"), !title && !flush && "pt-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** The quiet way out of a panel: its page, or the rest of its list. Opening /projects/<id> switches the project cookie, so a prefetch never reaches it. */
export function PanelLink({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <Link
      href={href}
      prefetch={projectIdFromPath(href) ? false : undefined}
      className={cn("group inline-flex min-h-6 items-center gap-0.5 text-xs font-medium whitespace-nowrap text-secondary transition-colors duration-[120ms] ease-instrument hover:text-fg", linkFocus, className)}
    >
      {children}
      <ChevronRight aria-hidden className="size-3.5 text-muted transition-colors duration-[120ms] ease-instrument group-hover:text-fg" strokeWidth={1.5} />
    </Link>
  );
}
