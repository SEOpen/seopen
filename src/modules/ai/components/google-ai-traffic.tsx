import Link from "next/link";
import { DataTable } from "@/components/ui/data-table";
import { FigureStrip, FigureView, type FigureData } from "@/components/ui/figure";
import { Section } from "@/components/ui/section";
import { Trend } from "@/components/ui/trend";
import { countDelta, rateDelta } from "@/lib/brief";
import { formatDay, formatNumber, formatPct } from "@/lib/format";
import type { GoogleAiView } from "@/modules/google/google-ai";
import { GSC_AI_FIRST_DAY } from "@/modules/google/types";

const TITLE = "Search Console: AI Overviews and AI Mode";

/**
 * What Search Console counts from AI Overviews and AI Mode in Google web search: how often they
 * showed the site and the clicks they sent, by day and page. Stored data only, so it costs nothing,
 * and it needs Search Console, not tracked prompts.
 */
export function GoogleAiTraffic({ view }: { view: GoogleAiView }) {
  if (view.state === "no_search_console") {
    return (
      <Section title={TITLE}>
        <p className="text-sm text-secondary">
          <Link href="/gsc" className="text-accent hover:underline">
            Connect Search Console
          </Link>{" "}
          to see how often Google&apos;s AI Overviews and AI Mode show the site, and the clicks they send.
        </p>
      </Section>
    );
  }
  if (view.state === "not_read") {
    return (
      <Section title={TITLE}>
        <p className="text-sm text-secondary">
          {view.failed
            ? `Reading them didn't work: ${view.failed}`
            : `Read with the next Search Console sync, back to ${formatDay(GSC_AI_FIRST_DAY)}, the first day Google has them.`}
        </p>
      </Section>
    );
  }

  const { totals, previousTotals: before, current, previous } = view;
  const days = view.series.length;
  const period = `${formatDay(current.start)} – ${formatDay(current.end)}`;
  const description = `How often Google showed the site in an AI Overview or AI Mode, and the clicks it sent, ${period}${previous ? ` against the ${days} days before` : ""}. They're part of the Search Console totals, not added to them. Google gives no position or searches for them.`;

  if (!totals.impressions && !view.pages.length) {
    return (
      <Section title={TITLE} description={description}>
        <p className="text-sm text-secondary">
          No AI Overview or AI Mode impressions from {formatDay(current.start)} to {formatDay(view.checkedThrough)}.
        </p>
      </Section>
    );
  }

  const figures: FigureData[] = [
    { id: "ai-impressions", state: "value", label: "Impressions", value: formatNumber(totals.impressions), delta: before ? countDelta(totals.impressions, before.impressions) : null, caption: "times an AI answer showed the site" },
    { id: "ai-clicks", state: "value", label: "Clicks", value: formatNumber(totals.clicks), delta: before ? countDelta(totals.clicks, before.clicks) : null, caption: "from AI Overviews and AI Mode" },
    { id: "ai-ctr", state: "value", label: "Click rate", value: formatPct(totals.ctr, totals.ctr < 0.01 ? 2 : 1), delta: before && before.impressions ? rateDelta(totals.ctr, before.ctr) : null, caption: "clicks per impression" },
    view.share == null
      ? { id: "ai-share", state: "empty", label: "Share of impressions", text: "No Google impressions in the period." }
      : { id: "ai-share", state: "value", label: "Share of impressions", value: formatPct(view.share, 1), delta: view.previousShare != null ? rateDelta(view.share, view.previousShare) : null, caption: "of all Google web impressions" },
  ];

  return (
    <Section title={TITLE} description={description}>
      {view.failed && <p className="mb-3 text-xs text-muted">The newest read didn&apos;t work ({view.failed}). These are the figures read before it.</p>}
      <FigureStrip label="AI Overviews and AI Mode in Search Console">
        {figures.map((f) => (
          <FigureView key={f.id} small data={f} />
        ))}
      </FigureStrip>
      <div className="mt-6">
        <Trend
          points={view.series.map((d) => ({ date: d.date, value: d.impressions }))}
          previous={view.previousSeries?.map((d) => ({ date: d.date, value: d.impressions }))}
          label="AI impressions"
          previousLabel={`Previous ${days} days`}
          counts
          noun="day"
          height={180}
        />
      </div>
      {view.pages.length > 0 && (
        <div className="mt-6">
          <DataTable
            filename="google-ai-pages"
            columns={[
              { key: "page", label: "Page", format: "url" },
              { key: "impressions", label: "Impressions", format: "number" },
              ...(previous ? [{ key: "change", label: "Change", format: "delta" as const }] : []),
              { key: "clicks", label: "Clicks", format: "number" },
              { key: "ctr", label: "Click rate", format: "pct" },
            ]}
            rows={view.pages.map((p) => ({ page: p.page, impressions: p.impressions, change: p.impressionsDelta, clicks: p.clicks, ctr: p.ctr }))}
          />
        </div>
      )}
    </Section>
  );
}
