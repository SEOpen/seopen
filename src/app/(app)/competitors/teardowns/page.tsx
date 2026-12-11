import Link from "next/link";
import { NoProject } from "@/components/require-project";
import { ButtonLink } from "@/components/ui/button";
import { Summary } from "@/components/ui/disclosure";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { PlanFeature } from "@/components/ui/plan-feature";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { locationName } from "@/lib/dataforseo/locations";
import { formatDate, formatNumber } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { CompetitorTabs } from "@/modules/domains/components/competitor-tabs";
import { leadSentence } from "@/modules/domains/teardown-text";
import { listTeardowns } from "@/modules/domains/teardowns";
import { rules } from "@/plan-policy/rules";

export const metadata = { title: "Competitor teardowns" };

const link = "text-accent underline-offset-3 hover:underline";

/** How a teardown gets here. The empty state says it in full; once one exists this stays under the tabs, folded. */
function HowTo() {
  return (
    <details className="group mb-4">
      <Summary className="w-fit rounded-sm text-sm text-secondary hover:text-fg">How to get a teardown</Summary>
      <div className="mt-2 max-w-[68ch] pl-5 text-sm text-secondary">
        <p>
          A teardown is written by your AI agent, not in the app.{" "}
          <Link href="/agents" className={link}>
            Connect your agent
          </Link>
          , then ask it to tear down a competitor (the seopen-teardown skill in SEOpen&apos;s plugin). It reads the site, buys a few numbers here, and saves the moves worth copying to this page with the{" "}
          <code className="font-mono text-xs">save_teardown</code> tool.
        </p>
      </div>
    </details>
  );
}

export default async function TeardownsPage() {
  const project = await getCurrentProject();
  const [teardowns, timeZone, ws] = await Promise.all([project ? listTeardowns(projectScope(project)) : [], currentTimeZone(), currentWorkspace()]);
  // A teardown buys its numbers with domain research, which this plan doesn't include. One saved before a downgrade still shows.
  const needsPlan = !rules.planIncludes(ws, "domains") && !teardowns.length;
  // Market only earns a mention per row when the teardowns were measured in more than one.
  const markets = new Set(teardowns.map((t) => t.locationCode));

  return (
    <>
      <PageHeader
        title="Competitor teardowns"
        description={`How a competitor wins its search traffic, and the moves worth copying${project ? ` for ${project.name}` : ""}.`}
        actions={
          <ButtonLink href="/agents" variant="secondary">
            Connect your agent
          </ButtonLink>
        }
      />
      <CompetitorTabs />
      {needsPlan ? (
        <PlanFeature module="domains" />
      ) : !project ? (
        <NoProject />
      ) : teardowns.length ? (
        <>
          <StatusLine items={["Written and saved by your AI agent", markets.size === 1 && `Measured in ${locationName(teardowns[0].locationCode)}`, `Newest saved ${formatDate(teardowns[0].createdAt, timeZone)}`]} />
          <HowTo />
          <Section title={`${formatNumber(teardowns.length)} saved ${teardowns.length === 1 ? "teardown" : "teardowns"}`} className="mt-0">
            <ul className="max-w-5xl border-t border-line-soft">
              {teardowns.map((t) => {
                const meta = [
                  `${t.moves} ${t.moves === 1 ? "move" : "moves"}`,
                  markets.size > 1 ? locationName(t.locationCode) : null,
                  t.creditsSpent ? rules.creditsText(t.creditsSpent, { short: true }) : null,
                ].filter(Boolean);
                return (
                  <li key={t.id} className="border-b border-line-soft">
                    <Link
                      href={`/competitors/teardowns/${t.id}`}
                      className="group -mx-3 grid gap-x-8 gap-y-2 rounded-md px-3 py-5 transition-colors duration-[120ms] ease-instrument hover:bg-surface-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent @3xl/main:grid-cols-[12rem_minmax(0,1fr)]"
                    >
                      <div className="min-w-0">
                        <p className="text-[17px] font-medium [overflow-wrap:anywhere] group-hover:underline group-hover:underline-offset-3">{t.domain}</p>
                        <p className="mt-1 flex flex-wrap gap-x-2 text-xs text-muted">
                          <span className="data">{formatDate(t.createdAt, timeZone)}</span>
                          {meta.map((m) => (
                            <span key={m} className="before:mr-2 before:content-['·']">
                              {m}
                            </span>
                          ))}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="max-w-[68ch] text-[15px] leading-6 text-pretty [overflow-wrap:anywhere]">{leadSentence(t.summary, 320)}</p>
                        {t.topMove && (
                          <p className="mt-2 max-w-[68ch] text-sm leading-6 text-secondary [overflow-wrap:anywhere]">
                            <span className="font-medium text-fg">Top move: </span>
                            {t.topMove}
                          </p>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </Section>
        </>
      ) : (
        <EmptyState
          title="No teardowns yet"
          description="This page lists what your AI agent wrote about each competitor: how the site wins its search traffic, and the moves worth copying. Connect your agent, then ask it to tear down a competitor with SEOpen's plugin (the seopen-teardown skill). It reads the site, buys a few numbers here, and saves the result with the save_teardown tool."
          action={<ButtonLink href="/agents">Connect your agent</ButtonLink>}
        />
      )}
    </>
  );
}
