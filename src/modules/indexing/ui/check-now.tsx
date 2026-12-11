"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { HeaderMessage } from "@/components/ui/header-message";
import type { ActionResult } from "@/lib/action-result";

/**
 * Indexing's "Check now" with an answer. The action only asks the worker for a run (one per project at a
 * time) and returns nothing, so without this the button looked dead. What it says is what was asked for,
 * never that a check finished. `action` is `checkIndexingNow` bound to the project.
 */
export function CheckIndexingNow({ action, every }: { action: () => Promise<ActionResult>; /** How often the check runs on its own: "every 4 hours". */ every: string }) {
  const [state, submit, pending] = useActionState(async (): Promise<{ asked: true } | { error: string }> => {
    const result = await action();
    return result?.error ? { error: result.error } : { asked: true };
  }, null);
  return (
    <form action={submit}>
      <Button type="submit" variant="secondary" size="sm" disabled={pending}>
        {pending ? "Asking…" : "Check now"}
      </Button>
      {state && (
        <HeaderMessage>
          {"error" in state ? (
            <Callout role="alert" tone="warn">
              {state.error}
            </Callout>
          ) : (
            <Callout role="status" title="A check was asked for">
              It runs in the background: it reads the sitemap, asks Google about the pages that are due where Search Console is connected, and tells IndexNow what changed where that is on. Open this page again in a few minutes to see what it found. Without the button, the same check runs {every}.
            </Callout>
          )}
        </HeaderMessage>
      )}
    </form>
  );
}
