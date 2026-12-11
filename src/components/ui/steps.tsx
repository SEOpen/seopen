import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Where someone is in a flow of a few steps: each step's number and name, the current one in the
 * text colour, the ones behind it ticked. It says where you are; it isn't a way to move, so the
 * steps aren't links.
 */
export function Steps({ steps, current, label = "Steps" }: { steps: readonly string[]; /** Index of the step being shown. */ current: number; label?: string }) {
  return (
    <ol aria-label={label} className="mb-5 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs">
      {steps.map((step, i) => {
        const done = i < current;
        const now = i === current;
        return (
          <li key={step} aria-current={now ? "step" : undefined} className="flex items-center gap-2">
            {i > 0 && <span aria-hidden className="h-px w-5 bg-line" />}
            <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px]", now ? "bg-fg text-bg" : "bg-surface-2 text-secondary")}>
              {done ? <Check aria-hidden className="size-3" strokeWidth={2} /> : i + 1}
            </span>
            <span className={cn(now ? "font-medium text-fg" : done ? "text-secondary" : "text-muted")}>
              {step}
              {done && <span className="sr-only"> (done)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
