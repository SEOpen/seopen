"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A folded block that a link elsewhere on the page can open: a `<details>` that opens itself when the
 * address ends in `#<id>`, on arrival and whenever the hash changes. For a form that sits near the top
 * of a page but stays folded so the numbers keep their place, with a header button that goes to it:
 * one press opens the form and scrolls to it. The link must be a plain `<a href="#id">`: a router
 * link changes the hash without the browser's `hashchange`. The `<details>` carries `group`, so a
 * `Summary` inside it turns its chevron.
 */
export function HashDetails({ id, className, children }: { id: string; className?: string; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const open = () => {
      if (window.location.hash === `#${id}` && ref.current) ref.current.open = true;
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [id]);
  return (
    <details ref={ref} id={id} className={cn("group scroll-mt-6", className)}>
      {children}
    </details>
  );
}
