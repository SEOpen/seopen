"use client";

import { useEffect, useRef, useTransition, type ReactNode } from "react";
import { Toggle } from "./toggle";

/**
 * A switch that saves the moment it is flipped: one on/off setting whose Server Action is already
 * bound to the new value (`setThing.bind(null, !on)`), so nothing is read from the form. For a
 * setting that stands alone on its row; a switch among other fields is a plain `Toggle` in that form.
 * A flip while one is being saved is put back, so the switch never shows what wasn't sent. Anything
 * the action throws goes to the page's error.tsx.
 */
export function ToggleForm({
  action,
  on,
  label,
  hint,
  name = "on",
  className,
}: {
  /** Saves the opposite of `on`. */
  action: () => Promise<void>;
  /** The saved state. */
  on: boolean;
  label: ReactNode;
  /** What it does when on, in a sentence. */
  hint?: ReactNode;
  name?: string;
  className?: string;
}) {
  const [pending, start] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  // The box is the browser's own once flipped, so a saved state that changed elsewhere is written back to it.
  useEffect(() => {
    const box = form.current?.querySelector<HTMLInputElement>('input[role="switch"]');
    if (box && !pending) box.checked = on;
  }, [on, pending]);

  return (
    <form
      ref={form}
      action={action}
      aria-busy={pending}
      className={className}
      onChange={(e) => {
        // The change bubbles up from the switch; React types the target as the form.
        const box: EventTarget = e.target;
        if (!(box instanceof HTMLInputElement)) return;
        if (pending) {
          box.checked = !box.checked;
          return;
        }
        start(async () => {
          await action();
        });
      }}
    >
      <Toggle name={name} label={label} hint={hint} defaultChecked={on} />
    </form>
  );
}
