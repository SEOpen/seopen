"use client";

import { Activity } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { RunList } from "@/components/ui/run-list";
import { activitySummary, inFlight, watched, type RunReading } from "@/lib/activity";
import { cn } from "@/lib/utils";
import { focusRing, idle, railIcon, rowClass } from "./nav-links";
import { useDismiss } from "./use-dismiss";

interface ActivityAnswer {
  project: { id: number; name: string } | null;
  runs: RunReading[];
  failed: { id: string; label: string; line: string; href: string }[];
}

/** While something runs the pollers write every 30 seconds to 2 minutes, so asking faster shows nothing new. At rest, a slow look is enough. */
const BUSY_MS = 30_000;
const IDLE_MS = 120_000;

/**
 * What is running for the current project, from anywhere in the app: a row in the sidebar that
 * says how many checks are under way and how many need a look, and opens the list. It asks
 * /api/projects/activity after each navigation and then on a slow clock, only while the tab is showing.
 */
export function ActivityIndicator() {
  const pathname = usePathname();
  const [answer, setAnswer] = useState<ActivityAnswer | null>(null);
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpenOn(null), []);
  useDismiss(open, close, root, button);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | undefined;
    let stopped = false;

    const ask = () => {
      clearTimeout(timer);
      if (stopped || document.visibilityState !== "visible") return;
      request?.abort();
      request = new AbortController();
      fetch("/api/projects/activity", { signal: request.signal })
        .then((res) => (res.ok ? (res.json() as Promise<ActivityAnswer>) : null))
        .then((body) => {
          if (stopped) return;
          if (body) setAnswer(body);
          timer = setTimeout(ask, body && watched(body.runs).length ? BUSY_MS : IDLE_MS);
        })
        // A failed or aborted look keeps the last answer; the next one tries again.
        .catch(() => {
          if (!stopped) timer = setTimeout(ask, IDLE_MS);
        });
    };

    ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      stopped = true;
      clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", ask);
    };
  }, [pathname]);

  const running = answer ? inFlight(answer.runs).length : 0;
  const failed = answer?.failed.length ?? 0;
  const summary = activitySummary(running, failed);
  const busy = running > 0;

  return (
    <div
      ref={root}
      className="relative"
      onBlur={(e) => {
        if (e.relatedTarget && !root.current?.contains(e.relatedTarget as Node)) close();
      }}
    >
      <button ref={button} type="button" aria-expanded={open} aria-haspopup="dialog" title={`Activity: ${summary}`} onClick={() => setOpenOn(open ? null : pathname)} className={cn(rowClass, "relative w-full", open ? "bg-surface-2 text-fg" : idle)}>
        <Activity aria-hidden className={railIcon} strokeWidth={1.5} />
        <span className="min-w-0 flex-1 truncate text-left rail:sr-only">Activity</span>
        {(busy || failed > 0) && (
          <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted rail:hidden">
            {/* A dot beside the words, never colour alone: still under reduced motion. */}
            <span aria-hidden className={cn("size-1.5 rounded-full", failed > 0 && !busy ? "bg-bad" : "bg-fg motion-safe:animate-pulse")} />
            {summary}
          </span>
        )}
        {(busy || failed > 0) && <span aria-hidden className={cn("absolute top-1.5 right-1.5 hidden size-1.5 rounded-full rail:block", failed > 0 && !busy ? "bg-bad" : "bg-fg")} />}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Activity"
          onClick={(e) => {
            if ((e.target as HTMLElement).closest("a")) close();
          }}
          className="absolute bottom-full left-0 z-50 mb-1.5 flex max-h-[min(28rem,70dvh)] w-full flex-col md:w-80 overflow-y-auto rounded-lg border border-control-edge bg-surface p-3 text-fg rail:bottom-0 rail:left-full rail:mb-0 rail:ml-2"
        >
          <p className="text-sm font-medium">{answer?.project ? answer.project.name : "Activity"}</p>
          <p role="status" className="text-xs text-muted">
            {answer ? summary : "Checking what is running…"}
          </p>
          {answer && <RunList runs={answer.runs} now={new Date()} compact className="mt-2 border-t border-line-soft" />}
          {answer && answer.failed.length > 0 && (
            <ul className="mt-2 flex flex-col divide-y divide-line-soft border-t border-line-soft">
              {answer.failed.map((f) => (
                <li key={f.id} className="flex flex-col gap-0.5 py-2">
                  <Link href={f.href} prefetch={false} className={cn("self-start text-sm font-medium underline-offset-3 hover:underline", focusRing)}>
                    {f.label}
                  </Link>
                  <span className="text-xs text-secondary">{f.line}</span>
                </li>
              ))}
            </ul>
          )}
          {answer && !answer.runs.length && !answer.failed.length && (
            <p className="mt-2 border-t border-line-soft pt-2 text-xs text-secondary">
              {answer.project ? "Nothing is running right now. Checks run on their own, and each one shows here while it works." : "Add a project to see its checks here while they run."}
            </p>
          )}
          {answer?.project && (
            <Link href={`/projects/${answer.project.id}`} prefetch={false} className={cn("mt-2 self-start border-t border-line-soft pt-2 text-xs text-accent underline-offset-3 hover:underline", focusRing)}>
              What runs and when, on the Overview
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
