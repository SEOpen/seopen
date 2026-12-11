import { Suspense, type ReactNode } from "react";
import { Briefing } from "@/components/ui/briefing";
import { FigureView, type FigureData } from "@/components/ui/figure";
import { StatusLine } from "@/components/ui/status-line";
import { formatShortDate } from "@/lib/format";
import { currentTimeZone } from "@/lib/workspace/current";
import { settle, type Loaded } from "@/modules/keywords/dfs";

/** A sentence and its figures. A page with no figures to show draws no empty strip. */
export function DomainBriefing({ sentence, figures }: { sentence: ReactNode; figures: FigureData[] }) {
  if (!figures.length) return <Briefing sentence={sentence} />;
  return (
    <Briefing sentence={sentence}>
      {figures.map((f) => (
        <FigureView key={f.id} data={f} />
      ))}
    </Briefing>
  );
}

type Loads = () => Promise<Loaded<unknown>>[];

/**
 * When the numbers on the page were looked up, in words. Reads the same memoized `loadOnce` calls the
 * page does, so it never adds a paid call: pass `loads` only where the page itself would make them. With
 * several, the oldest date, so it can't overstate how fresh the page is. Null when a load failed: the
 * page's own sections show the error.
 */
async function lookedUp(loads: Loads): Promise<string | null> {
  const settled = await settle(() => Promise.all(loads()));
  if (!settled.ok) return null;
  const dates = settled.value.flatMap((l) => (l.state === "ready" && l.fetchedAt ? [new Date(l.fetchedAt).getTime()] : []));
  if (!dates.length) return "Not looked up yet";
  return `Looked up ${formatShortDate(new Date(Math.min(...dates)), await currentTimeZone())}`;
}

async function LookedUp({ loads }: { loads: Loads }) {
  const text = await lookedUp(loads);
  return text ? <>{text}.</> : null;
}

export function LookedUpNote({ loads }: { loads: Loads }) {
  return (
    <Suspense fallback={null}>
      <LookedUp loads={loads} />
    </Suspense>
  );
}

type StatusItem = string | null | false | undefined;

async function DatedStatus({ items, loads }: { items: readonly StatusItem[]; loads: Loads }) {
  return <StatusLine items={[...items, await lookedUp(loads)]} />;
}

/**
 * The line under the tabs: whose numbers these are, the market, how long a lookup is kept and, once
 * there's something to date, when it was looked up. The date waits on the page's own loads, so the
 * line shows without it first rather than holding the page.
 */
export function DomainStatus({ items, loads }: { items: readonly StatusItem[]; loads?: Loads }) {
  if (!loads) return <StatusLine items={items} />;
  return (
    <Suspense fallback={<StatusLine items={items} />}>
      <DatedStatus items={items} loads={loads} />
    </Suspense>
  );
}
