import type { ReactNode } from "react";
import { watched, type RunReading } from "@/lib/activity";
import { AutoRefresh } from "./auto-refresh";
import { RunList } from "./run-list";

/**
 * What is running, on the page it belongs to: the same row the project home and the sidebar's
 * Activity panel show (`RunRow`), in a panel above the page's numbers. While a run worth watching is
 * under way the page refreshes on its own, so no page asks for a reload. `children` is the one
 * sentence only this module can say, such as what a rank check does with a keyword that came back
 * missing. Nothing is drawn with nothing running.
 */
export function RunPanel({
  runs,
  now,
  seconds = 10,
  refresh = true,
  children,
}: {
  runs: readonly RunReading[];
  now: Date;
  /** How often the page refreshes while a run is watched. */
  seconds?: number;
  /** Off for a preview drawn from fixtures, which has nothing to refresh for. */
  refresh?: boolean;
  children?: ReactNode;
}) {
  if (!runs.length) return null;
  return (
    <div data-run-panel className="panel mb-5 px-4 py-1">
      {refresh && watched(runs).length > 0 && <AutoRefresh seconds={seconds} />}
      <RunList runs={runs} now={now} />
      {children && <p className="border-t border-line-soft py-2.5 text-xs text-muted">{children}</p>}
    </div>
  );
}
