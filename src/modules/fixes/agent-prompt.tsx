"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Summary } from "@/components/ui/disclosure";

/**
 * What to paste into a coding agent that's connected to SEOpen. The button that copies it is always
 * in view; the prompt itself is long, so it folds away under the button for anyone who wants to read it first.
 */
export function AgentPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" size="sm" onClick={() => navigator.clipboard.writeText(prompt).then(() => setCopied(true))}>
        {copied ? "Copied" : "Copy the prompt"}
      </Button>
      <details className="group w-full">
        <Summary className="w-fit text-xs text-muted hover:text-fg">Read the prompt</Summary>
        <code className="mt-2 block w-full rounded-sm bg-surface-2 px-3 py-2 font-mono text-xs leading-5 break-words whitespace-pre-wrap">{prompt}</code>
      </details>
    </div>
  );
}
