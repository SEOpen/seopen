import Link from "next/link";
import { NoProject } from "@/components/require-project";
import { CheckFailureCallout } from "@/components/ui/check-failure-callout";
import { DataTable } from "@/components/ui/data-table";
import { FigureStrip, FigureView } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { checkGate } from "@/lib/billing/check-gate";
import { isFree, showsDollarCosts } from "@/lib/billing/gates";
import { failureAgain, failureLink, lastTry, pageFailure, type CheckFailure } from "@/lib/check-failure";
import { formatDate, formatDateTimeZoned, formatNumber, formatShortDate, formatUsd } from "@/lib/format";
import { jobRhythmWords } from "@/lib/job-schedule";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { aioCoverage, aioSource } from "@/modules/ai/brief";
import { GoogleAiTraffic } from "@/modules/ai/components/google-ai-traffic";
import { activeRun, getAioSummary, getLlmMentions, listPrompts, mentionsFailure } from "@/modules/ai/data";
import { aioFailure, mentionsCheckFailure } from "@/modules/ai/failure";
import { LLM_MENTIONS_COST_USD } from "@/modules/ai/platforms";
import { googleAiView } from "@/modules/google/google-ai";

export const metadata = { title: "Google AI" };

const link = "text-accent underline-offset-3 hover:underline";

/** Google AI data that lives on another module's page, so this page can point at it. */
const ELSEWHERE = [
  { href: "/rank", label: "AI Overviews on your tracked keywords", what: "which of your keywords show an AI Overview, and whether it cites you, in Rankings" },
  { href: "/analytics", label: "Visits from AI assistants", what: "sessions that arrived from ChatGPT, Perplexity, Gemini and others, in Analytics" },
  { href: "/audit", label: "AI crawler access", what: "whether robots.txt and your server let AI crawlers read the site, in Site audit" },
];

/**
 * Google's AI search in one place: what Search Console counts from AI Overviews and AI Mode (every
 * plan, no tracked prompts needed), the weekly AI Overview check on tracked prompt keywords, and the
 * mentions table. Stored data only, so opening the page costs nothing.
 */
export default async function GoogleAiPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);
  const [ws, gate, timeZone, prompts, aio, mentions, mentionsFailed, running, googleAi] = await Promise.all([
    currentWorkspace(),
    checkGate(project.workspaceId),
    currentTimeZone(),
    listPrompts(scope),
    getAioSummary(scope),
    getLlmMentions(scope),
    mentionsFailure(scope),
    activeRun(scope),
    googleAiView(scope),
  ]);
  // The weekly checks a run makes beside its answers can fail on their own, leaving older numbers below.
  const aioFailed = !running && aio.failed ? pageFailure(aioFailure(aio.failed, timeZone), gate("ai", project.id)) : null;
  const mentionsFailedCheck = !running && mentionsFailed ? pageFailure(mentionsCheckFailure(mentionsFailed, timeZone), gate("ai", project.id)) : null;
  const showCost = showsDollarCosts(ws);
  // How far the AI Overview numbers reach, said only while some keywords still wait for their first check.
  const coverage = aioCoverage(aio.checked, prompts.filter((p) => p.active && p.keyword).length);

  return (
    <>
      <PageHeader
        title="Google AI"
        description={`How often Google's AI Overviews and AI Mode show ${project.name}, and the clicks they send.`}
      />
      <StatusLine
        items={[
          "Search Console and SEOpen's weekly check",
          aio.lastAt && `AI Overviews checked ${formatDate(aio.lastAt, timeZone)}`,
          // The weekly check rides the AI visibility run, which Free doesn't get and a project with no prompts has nothing to check.
          prompts.length > 0 && !isFree(ws) && `Checked ${jobRhythmWords("ai.run", timeZone)}`,
        ]}
      />

      {/* Search Console's own figures: they need no tracked prompts and cost nothing, so every plan sees them. */}
      <GoogleAiTraffic view={googleAi} />

      {prompts.length > 0 ? (
        <>
          <Section title="AI Overviews on your prompt keywords" description={aioSource(project)}>
            <WeeklyCheckFailed failure={aioFailed} from={aio.lastAt} timeZone={timeZone} />
            {aio.checked ? (
              <>
                <FigureStrip label="AI Overviews on your prompt keywords">
                  <FigureView
                    small
                    data={{ id: "present", state: "value", label: "Show an AI Overview", value: `${formatNumber(aio.present)} of ${formatNumber(aio.checked)}`, delta: null, caption: "keywords checked", help: "Of the keywords checked, how many had an AI Overview in Google's results when the weekly check looked. A keyword is the search form of a tracked prompt." }}
                  />
                  <FigureView small data={{ id: "cited", state: "value", label: "Cite you", value: formatNumber(aio.cited), delta: null, caption: "keywords where it links to you" }} />
                  <FigureView small data={{ id: "named", state: "value", label: "Name you", value: formatNumber(aio.mentioned), delta: null, caption: "keywords where it mentions you" }} />
                </FigureStrip>
                {coverage && <p className="mt-2 text-xs text-muted">{coverage}</p>}
              </>
            ) : (
              <p className="text-sm text-secondary">Not checked yet. Each run checks keywords once a week{showCost && " (≈ $0.0012 per keyword)"}.</p>
            )}
          </Section>

          <Section
            title="Mentions across AI answers"
            description={`How often each domain turns up in a database of AI answers, beyond your tracked questions. Refreshed weekly with the run${showCost ? ` (≈ ${formatUsd(LLM_MENTIONS_COST_USD)})` : ""}.${mentions ? ` Fetched ${formatDate(mentions.fetchedAt, timeZone)}.` : ""}`}
          >
            <WeeklyCheckFailed failure={mentionsFailedCheck} from={mentions?.fetchedAt ?? null} timeZone={timeZone} />
            {mentions ? (
              <DataTable
                filename="ai-mentions"
                searchable={false}
                columns={[
                  { key: "brand", label: "Brand" },
                  { key: "overview", label: "AI Overview", format: "number" },
                  { key: "chatgpt", label: "ChatGPT", format: "number" },
                  { key: "volume", label: "AI volume", format: "number", help: "The search volume of the questions whose AI answers mention the domain, on Google AI Overviews and ChatGPT together." },
                ]}
                rows={[...new Set(mentions.rows.map((r) => r.domain))].map((domain) => {
                  const g = mentions.rows.find((r) => r.domain === domain && r.platform === "google");
                  const c = mentions.rows.find((r) => r.domain === domain && r.platform === "chat_gpt");
                  return { brand: g?.own || c?.own ? `${domain} (you)` : domain, overview: g?.mentions, chatgpt: c?.mentions, volume: (g?.aiSearchVolume ?? 0) + (c?.aiSearchVolume ?? 0) };
                })}
              />
            ) : (
              <p className="text-sm text-secondary">Fetched with the next run.</p>
            )}
          </Section>
        </>
      ) : (
        <Section title="AI Overviews on your prompt keywords">
          <p className="text-sm text-secondary">
            Checked weekly for the keyword of each tracked prompt.{" "}
            <Link href="/ai/prompts" className={link}>
              Add prompts
            </Link>{" "}
            in AI visibility to start.
          </p>
        </Section>
      )}

      <Section title="More about AI search" description="Kept with the data each one comes from.">
        <ul className="flex flex-col gap-2 text-sm">
          {ELSEWHERE.map((e) => (
            <li key={e.href}>
              <Link href={e.href} className={link}>
                {e.label}
              </Link>
              <span className="text-secondary">: {e.what}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/** A weekly check the newest run made that couldn't run: when, why, and that the numbers below are from before it. */
function WeeklyCheckFailed({ failure, from, timeZone }: { failure: CheckFailure | null; from: Date | null; timeZone: string }) {
  if (!failure?.at) return null;
  return (
    <CheckFailureCallout
      title={`${lastTry(failure)} (${formatDateTimeZoned(failure.at, timeZone)})`}
      reason={failure.reason}
      from={from && `These are the ${formatShortDate(from, timeZone)} numbers.`}
      again={failureAgain(failure, null)}
      link={failureLink(failure)}
    />
  );
}
