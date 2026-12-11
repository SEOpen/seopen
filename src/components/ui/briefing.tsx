import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The top of every module page, as one panel: a plain sentence saying what changed and against what, then
 * three or four figures in a ruled band under it. The sentence comes from a pure function over stored
 * data, so it costs nothing to load, and "nothing moved" is a real, calm answer. The figures lead the eye;
 * the sentence is the one line that says what they add up to. `foot` is for what qualifies them: the counts
 * the figures leave out and the notes on how they were measured, in a quiet ruled row at the bottom of
 * the panel, so no loose lines sit between the summary and the page under it.
 */
export function Briefing({ sentence, children, foot, className }: { sentence: ReactNode; children?: ReactNode; foot?: ReactNode; className?: string }) {
  return (
    <section aria-label="Summary" className={cn("panel @container overflow-clip", className)}>
      {/* A sentence can name a project or quote a domain with nowhere to break, which on a phone would widen the page. */}
      <p className="max-w-[80ch] px-5 py-4 text-[17px] leading-6 font-medium tracking-[-0.01em] text-pretty text-fg [overflow-wrap:anywhere]">{sentence}</p>
      {children && (
        <div role="group" aria-label="Key numbers" className="figure-board">
          {children}
        </div>
      )}
      {/* Its parts can each render nothing, so an empty foot draws no rule. */}
      {foot && <div className="flex flex-col gap-2 border-t border-line-soft px-5 py-3 text-xs leading-5 text-muted empty:hidden">{foot}</div>}
    </section>
  );
}
