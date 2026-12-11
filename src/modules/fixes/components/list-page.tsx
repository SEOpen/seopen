import Link from "next/link";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Figure } from "@/components/ui/figure";
import { FilterBar } from "@/components/ui/filter-bar";
import { Input, Label, Select } from "@/components/ui/input";
import { MetricHelp } from "@/components/ui/metric-help";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { canSeeFixReports } from "@/lib/billing/gates";
import { loadBillingWorkspace } from "@/lib/billing/workspace";
import { formatNumber } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { doneCrawls } from "@/modules/audit/queries";
import { AgentPrompt } from "../agent-prompt";
import { FIX_TABS, fixesFigures, fixesSentence, tabFigures, tabSentence, type FixTabKey } from "../brief";
import { fixTitle, type FixKind } from "../catalog";
import { googleAiFigures } from "../google-ai";
import { coveredPairs, fixCounts, fixResultLines, listFixes, openInCodeCount, similarPairs } from "../queries";
import { GIVE_UP_DAYS, visitsMeaning } from "../results";
import { organicVisits } from "../visits";
import { FixRow, KIND_LABEL } from "./fix-row";
import { FixesStatus, FixesTabs, ReportsLocked, SearchConsoleNotice } from "./frame";

/** How many fixes a tab lists: the ones that matter most, by `byPriority`. */
const SHOWN = 100;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)?.trim() || undefined;

const PAGES: Record<FixTabKey, { title: string; description: (domain: string) => string }> = {
  open: { title: "Fixes", description: (d) => `What is worth changing on ${d}, most important first, with what to change on each page.` },
  checking: { title: "Fixes being checked", description: () => "Changes that were made and are waiting to show on the live page, or are live and having their clicks measured." },
  done: { title: "Finished fixes", description: () => "Fixes whose 28-day result is in, and issues a later crawl or sync no longer finds, with what each change did." },
  dismissed: { title: "Dismissed fixes", description: () => "Fixes set aside on purpose, kept here so they can be put back." },
};

const EMPTY: Record<FixTabKey, { title: string; description: string; action: { label: string; href: string } }> = {
  open: { title: "Nothing to fix right now", description: "New fixes show here after the next site audit, and after each daily Search Console sync.", action: { label: "Run a site audit", href: "/audit/crawls" } },
  checking: { title: "Nothing is being checked", description: "A fix moves here when you or your agent marks it as changed. SEOpen then looks for the change on the live page and compares the page's clicks before and after.", action: { label: "See what to fix", href: "/fixes" } },
  done: { title: "No finished fixes yet", description: "A fix is finished when its 28-day result is in, or when a later crawl or sync no longer finds the issue.", action: { label: "See what is being checked", href: "/fixes/checking" } },
  dismissed: { title: "Nothing is dismissed", description: "Dismiss a fix you don't plan to make and it moves here, off the list. It can be put back at any time.", action: { label: "See what to fix", href: "/fixes" } },
};

const KINDS = Object.keys(KIND_LABEL) as FixKind[];

/**
 * One tab of the Fixes list. Every tab is the same page over a different set of statuses: the
 * sentence, its figures, then the fixes as rows. The filters (`q` for a page's address, `kind`, and
 * `code` for one kind of issue, which a Site audit issue links with) go to the list's own query, so
 * they search every fix and not only the hundred shown; the tab row carries them from tab to tab.
 */
export async function FixListPage({ tab: key, searchParams }: { tab: FixTabKey; searchParams: Record<string, string | string[] | undefined> }) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const tab = FIX_TABS.find((t) => t.key === key)!;
  const page = PAGES[key];
  const scope = projectScope(project);
  const q = one(searchParams.q);
  const code = one(searchParams.code);
  const kind = KINDS.find((k) => k === one(searchParams.kind));
  const filtered = !!(q || code || kind);

  // Logged changes have their own tab, so the list and its counts are the findings alone.
  // The newest crawl's similar pairs: each is one fix here and two errors on Site audit, which the opening line says.
  const pairsNow = key === "open" ? doneCrawls(scope, 1).then(([crawl]) => (crawl ? similarPairs(scope, crawl) : { all: 0, open: 0 })) : Promise.resolve({ all: 0, open: 0 });
  const [counts, list, billing, agentCanFix, timeZone, pairs] = await Promise.all([
    fixCounts(scope, { notSource: "manual" }),
    listFixes(scope, { status: tab.statuses, notSource: "manual", code, kind, urlContains: q }, SHOWN),
    loadBillingWorkspace(project.workspaceId),
    key === "open" ? openInCodeCount(scope) : 0,
    currentTimeZone(),
    pairsNow,
  ]);
  const reports = canSeeFixReports(billing);
  const [[lines, visits, ai], covers] = await Promise.all([
    reports ? Promise.all([fixResultLines(scope), organicVisits(scope, list.rows), googleAiFigures(scope, list.rows)]) : ([[], null, null] as const),
    coveredPairs(scope, list.rows.filter((f) => f.code === "duplicate-content").map((f) => f.url)),
  ]);
  const nothingAnywhere = !Object.values(counts).some(Boolean);
  const inTab = tab.statuses.reduce((n, s) => n + counts[s], 0);
  const withoutCode = `${tab.href}${query({ q, kind })}`;

  return (
    <>
      <PageHeader
        title={page.title}
        description={page.description(project.domain)}
        actions={
          key === "open" && (
            <ButtonLink href="/fixes/changes#log-a-change" variant="secondary">
              Log a change
            </ButtonLink>
          )
        }
      />
      <FixesTabs />
      <FixesStatus searchConsole={!!project.gscProperty} timeZone={timeZone} more={key === "checking" ? `A change not seen on the live page within ${GIVE_UP_DAYS} days stops being looked for` : null} />
      <SearchConsoleNotice connected={!!project.gscProperty} />

      {key === "open" ? (
        <Briefing sentence={fixesSentence(project.domain, counts, agentCanFix, lines[0]?.sentence ?? null, pairs.open)}>
          {fixesFigures(counts, agentCanFix).map((f) => (
            <Figure key={f.label} label={f.label} value={f.value} href={f.href} caption={f.caption} help={f.help} />
          ))}
        </Briefing>
      ) : (
        <Briefing sentence={tabSentence(key, counts, lines[0]?.sentence ?? null)}>
          {inTab > 0 && key !== "dismissed" && tabFigures(key, counts).map((f) => <Figure key={f.label} label={f.label} value={f.value} help={f.help} />)}
        </Briefing>
      )}

      {key === "open" && counts.open > 0 && (
        <Card className="mt-6">
          <CardBody className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div className="max-w-[72ch] min-w-0 flex-[1_1_18rem]">
              <h2 className="text-[15px] font-medium">Fix them with your agent</h2>
              <p className="mt-1 text-sm text-secondary">
                Connect Claude Code, Cursor or another coding agent with a key that can make changes on the{" "}
                <Link href="/agents" className="underline underline-offset-4">
                  Agents page
                </Link>
                , then give it this prompt from your site&apos;s repo. It makes the fixes that are in the code and records each one here.
              </p>
            </div>
            <div className="min-w-0 flex-[1_1_14rem]">
              <AgentPrompt prompt={`Use SEOpen's MCP tools to fix what's on the list for ${project.domain}. Call list_fixes for the ones of kind code, and get_fix for each before changing anything. Work on a seopen/fixes branch, make the smallest change that fixes it, run the build, and commit. Call mark_fix_applied with the commit. Once it's deployed, call verify_fix and tell me what it says.`} />
            </div>
          </CardBody>
        </Card>
      )}

      {/* The newest line already opens the page. */}
      {key === "done" && lines.length > 1 && (
        <Section title="What else the fixes did" description="Fixes of one kind that went live on one day are read together, at the longest checkpoint all of them have.">
          <ul className="flex flex-col gap-2 text-sm">
            {lines.slice(1, 9).map((l) => (
              <li key={l.sentence}>{l.sentence}</li>
            ))}
          </ul>
        </Section>
      )}
      {!reports && (key === "checking" || key === "done") && counts.applied + counts.live + counts.measured > 0 && <ReportsLocked />}

      {nothingAnywhere ? (
        <div className="mt-8">
          <EmptyState title="Nothing on the list yet" description="Fixes come from a finished site audit and from Search Console's daily sync. Each one says what to change, and once it is changed SEOpen checks the live page and measures what it did." action={<ButtonLink href="/audit/crawls">Run a site audit</ButtonLink>} />
        </div>
      ) : inTab === 0 ? (
        <div className="mt-8">
          <EmptyState title={EMPTY[key].title} description={EMPTY[key].description} action={<ButtonLink href={EMPTY[key].action.href}>{EMPTY[key].action.label}</ButtonLink>} />
        </div>
      ) : (
        <Section
          title={tab.label}
          description={
            <>
              {list.total > list.rows.length ? `The ${formatNumber(list.rows.length)} that matter most, of ${formatNumber(list.total)}` : `${formatNumber(list.total)} ${list.total === 1 ? "fix" : "fixes"}`}
              {filtered && ` matching the filter, of ${formatNumber(inTab)}`}. Worst first, then the pages people see most. Open a row for the details.
            </>
          }
        >
          <FilterBar fold={{ active: [q, kind].filter(Boolean).length }}>
            <Label>
              Page address
              <Input name="q" type="search" defaultValue={q ?? ""} placeholder="/pricing" className="w-56" />
            </Label>
            <Label>
              Kind of fix
              <Select name="kind" defaultValue={kind ?? ""}>
                <option value="">Every kind</option>
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {KIND_LABEL[k]}
                  </option>
                ))}
              </Select>
            </Label>
            {/* One kind of issue, from a link on Site audit: it rides along when a filter changes. */}
            {code && <input type="hidden" name="code" value={code} />}
          </FilterBar>
          {code && (
            <p className="mb-3 text-xs text-secondary">
              Only “{fixTitle(code)}”.{" "}
              <Link href={withoutCode} className="font-medium text-accent underline-offset-3 hover:underline">
                Show every issue
              </Link>
            </p>
          )}
          {list.rows.length ? (
            <ul className="divide-y divide-line-soft border-y border-line-soft">
              {list.rows.map((f) => (
                <FixRow key={f.id} fix={f} projectId={project.id} reports={reports} visits={visits?.visits.get(f.id)} visitsSource={visits?.source ?? "plausible"} ai={ai?.get(f.id)} covers={covers.get(f.url)} timeZone={timeZone} />
              ))}
            </ul>
          ) : (
            <EmptyState level={3} title="No fixes match the filter" description={`Nothing under ${tab.label} matches. The other tabs keep the same filter.`} action={<ButtonLink href={tab.href} variant="secondary">Clear the filter</ButtonLink>} />
          )}
          {!!visits?.visits.size && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
              What {visits.source === "umami" ? "Umami" : "Plausible"} organic visits counts
              <MetricHelp label={`${visits.source === "umami" ? "Umami" : "Plausible"} organic visits`}>{visitsMeaning(visits.source)}</MetricHelp>
            </p>
          )}
        </Section>
      )}
    </>
  );
}

function query(params: Record<string, string | undefined>) {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const out = s.toString();
  return out ? `?${out}` : "";
}
