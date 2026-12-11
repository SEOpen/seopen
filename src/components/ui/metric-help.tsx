"use client";

import { CircleHelp } from "lucide-react";
import { useCallback, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useDismiss } from "@/components/shell/use-dismiss";
import { cn } from "@/lib/utils";

/** How far the note stays from the window's edge. */
const EDGE_PX = 12;

/**
 * Where the note's left edge goes: under the button's left edge, pulled back so the whole note
 * stays in the window. Pure, so the rule is tested without a browser.
 */
export function noteLeft(buttonLeft: number, noteWidth: number, viewport: number, edge = EDGE_PX): number {
  return Math.max(edge, Math.min(buttonLeft, viewport - edge - noteWidth));
}

/**
 * What a number means, behind a small button beside its label. It opens on a press, so it works on
 * touch and from the keyboard, where a `title` hover does neither; Escape or a press elsewhere
 * closes it. One or two sentences: how the number is worked out and what moves it. Anything longer
 * belongs in the Guide.
 */
export function MetricHelp({ label, children, className }: { /** What the note explains, for the button's name: "Health score". */ label: string; children: ReactNode; className?: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const note = useRef<HTMLSpanElement>(null);
  const id = useId();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(open, close, root, button);

  // Fixed to the window and placed from the button, so a table's scroll box or a tile's edge can't clip it.
  // Written to the element, not held in state: it is measured from the drawn note and must not draw it twice.
  useLayoutEffect(() => {
    const el = note.current;
    const at = button.current?.getBoundingClientRect();
    if (!open || !el || !at) return;
    el.style.top = `${at.bottom + 6}px`;
    el.style.left = `${noteLeft(at.left, el.offsetWidth, document.documentElement.clientWidth)}px`;
    // It doesn't follow the page: scrolling or resizing closes it.
    window.addEventListener("scroll", close, { capture: true, passive: true });
    window.addEventListener("resize", close);
    return () => {
      window.removeEventListener("scroll", close, { capture: true });
      window.removeEventListener("resize", close);
    };
  }, [open, close]);

  return (
    <span ref={root} className={cn("relative inline-flex align-middle", className)}>
      <button
        ref={button}
        type="button"
        aria-label={`What ${label} means`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        // The mark is 14px; the tap area grows around it without moving the label beside it.
        className={cn(
          "relative inline-flex size-4 items-center justify-center rounded-full text-muted transition-colors duration-[120ms] ease-instrument after:absolute after:-inset-1.5 hover:text-fg focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent",
          open && "text-fg",
        )}
      >
        <CircleHelp aria-hidden className="size-3.5" strokeWidth={1.5} />
      </button>
      {open && (
        <span
          ref={note}
          id={id}
          role="note"
          className="fixed z-50 block w-64 max-w-[calc(100vw-1.5rem)] rounded-lg border border-control-edge bg-surface px-3 py-2.5 text-left text-xs leading-5 font-normal tracking-normal text-secondary normal-case shadow-[var(--window-shadow)] [overflow-wrap:anywhere]"
        >
          {children}
        </span>
      )}
    </span>
  );
}
