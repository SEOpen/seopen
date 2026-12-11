import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import type { StartRow } from "@/components/ui/research-start";
import { SegmentedLinks } from "@/components/ui/segmented-links";
import { PlanFeature } from "@/components/ui/plan-feature";
import { SpendConfirm } from "@/components/ui/spend-confirm";
import { StatusLine } from "@/components/ui/status-line";
import { moduleTabs } from "@/components/shell/nav-model";
import { ModuleTabs } from "@/components/ui/tabs";
import { creditsFor, isFree } from "@/lib/billing/gates";
import { spendState } from "@/lib/billing/spend";
import { getCurrentProject, listCompetitors, normalizeDomain, type Project } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { workspaceScope } from "@/lib/workspace/current";
import { DomainEmpty } from "@/modules/domains/components/domain-empty";
import { siteRows } from "@/modules/domains/components/domain-start";
import { isHostname } from "@/modules/domains/transform";
import { costLabel } from "@/modules/keywords/format";
import { rules } from "@/plan-policy/rules";
import type { FetchMeta } from "./api";
import { loadPromptText } from "./brief";
import { filterHref } from "./logic";

export interface BacklinksTarget {
  project: Project | null;
  /** Domain under analysis, normalized. Null when there is no ?q= and no project, or when ?q= isn't a hostname. */
  target: string | null;
  /** The rejected ?q= input, when it isn't a hostname. Pages show BacklinksInvalid and make no API call. */
  invalid: string | null;
  /** True when the target is the current project's own domain. */
  isProjectDomain: boolean;
  /** The current workspace, for the DataForSEO calls. */
  workspaceId: number;
}

/** Target from ?q=, defaulting to the current project's domain. */
export async function resolveTarget(q: string | string[] | undefined): Promise<BacklinksTarget> {
  const [project, { workspaceId }] = await Promise.all([getCurrentProject(), workspaceScope()]);
  const raw = (Array.isArray(q) ? q[0] : q)?.trim();
  const normalized = raw ? normalizeDomain(raw) : (project?.domain ?? null);
  const invalid = raw && !isHostname(normalized ?? "") ? raw : null;
  const target = invalid ? null : normalized;
  return { project, target, invalid, isProjectDomain: !!project && target === project.domain, workspaceId };
}

/**
 * Why the current workspace can't spend, when the banner says so (suspended, no plan, unverified, trial
 * blocked), for a paid button's title. Undefined when it can.
 */
export async function spendRefusal(): Promise<string | undefined> {
  const { workspaceId } = await workspaceScope();
  return (await spendState(workspaceId)).refusal?.message;
}

/**
 * On the Free plan, which has no research credits: a page shows what Starter adds in place of a Run
 * (`RunNeeded` does it itself), hides its lookup forms, and reads only what's already saved.
 */
export async function onFreePlan(): Promise<boolean> {
  const { workspaceId } = await workspaceScope();
  return isFree((await spendState(workspaceId)).workspace);
}

/** The tab row, from the sidebar's table (src/components/shell/nav-model.ts). */
const TABS = moduleTabs("/backlinks");

/** The domain a page is about, for its status line: marked when it is the project's own. */
export const targetLabel = (target: string, own: boolean) => (own ? `${target} (your project)` : target);

/** A freshness sentence ("Last fetched Nov 6.") as one part of a status line, which takes no full stops. */
export const statusPart = (sentence: string) => sentence.replace(/\.$/, "");

/**
 * The project's own site and its competitors, as one press each for the start of the overview. A row
 * only puts the domain in the box: the page it opens shows the price and spends nothing until Run is
 * pressed. A database read, and none without a project.
 */
export async function startRows(project: Project | null, target: string): Promise<StartRow[] | undefined> {
  if (!project) return undefined;
  return siteRows(project.domain, await listCompetitors(projectScope(project)), target, (domain) => `/backlinks?q=${encodeURIComponent(domain)}`);
}

/**
 * Page header, domain search box, tabs and status line shared by every backlinks page. `title` names the
 * page: the module's name on Overview only. `status` is whose numbers these are and how fresh. Look up
 * only sets the domain; it spends nothing. `loading`: this is a Suspense fallback, where the tabs can't
 * go, because they read the query. Their rule holds the place. `typed`: a rejected ?q=, kept in the box
 * so it can be corrected.
 */
export function BacklinksHeader({
  title = "Backlinks",
  description,
  status,
  target,
  typed,
  actions,
  loading = false,
}: {
  title?: string;
  description?: ReactNode;
  status?: readonly (ReactNode | null | undefined | false)[];
  target: string | null;
  typed?: string;
  actions?: ReactNode;
  loading?: boolean;
}) {
  const q = target ? `?q=${encodeURIComponent(target)}` : "";
  return (
    <>
      <PageHeader
        title={title}
        description={description}
        actions={
          <>
            {actions}
            <form method="get" className="flex items-center gap-2">
              <Input name="q" defaultValue={typed ?? target ?? ""} placeholder="example.com" className="h-[38px] w-56" aria-label="Domain" />
              <Button type="submit" variant="secondary">
                Look up
              </Button>
            </form>
          </>
        }
      />
      {loading ? <div className="mb-5 h-[39px] shadow-[inset_0_-1px_0_var(--color-line)]" /> : <ModuleTabs tabs={TABS.map((t) => ({ ...t, href: `${t.href}${q}` }))} />}
      {status && <StatusLine items={status} />}
    </>
  );
}

/** Every backlinks page when ?q= isn't a domain: says so under the page's own title, with the box to fix it and nothing to spend. */
export function BacklinksInvalid({ invalid, title, description = "The links other sites point at a domain." }: { invalid: string; title?: string; description?: string }) {
  return (
    <>
      <BacklinksHeader title={title} description={description} target={null} typed={invalid} />
      <DomainEmpty invalid={invalid} title="Pick a domain" description="Enter a domain to see the links pointing to it." />
    </>
  );
}

/** Links that set one search param, keeping the others (e.g. All / New / Lost). The first option is the default. */
export function FilterPills({
  basePath,
  params,
  name,
  label,
  options,
}: {
  basePath: string;
  params: Record<string, string | undefined>;
  name: string;
  label: string;
  options: { value: string; label: string }[];
}) {
  const current = params[name] ?? options[0].value;
  return <SegmentedLinks label={label} options={options.map((o) => ({ href: filterHref(basePath, params, name, o.value, options[0].value), label: o.label, active: o.value === current }))} />;
}

/** First value of a search param. */
export function param(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

/** Footnote saying what the data cost: research credits on a hosted plan, never dollars; dollars without plans. */
export function CostNote({ metas, ttl }: { metas: FetchMeta[]; ttl: string }) {
  const spent = metas.reduce((n, m) => n + m.costUsd, 0);
  const estimate = metas.reduce((n, m) => n + m.estimateUsd, 0);
  const allCached = metas.every((m) => m.cached);
  return (
    <p className="mt-3 text-xs text-muted">
      {allCached ? "Loaded from saved data, no charge" : `Fetched now for ${rules.creditsText(creditsFor(spent), { short: true })}`}. A fresh load costs {costLabel(estimate)}, and is kept for {ttl}.
    </p>
  );
}

/** True when the URL asks to spend (?run=1) and SEOpen's own page sent it. Only Run buttons that show the cost add it. */
export { wantsRun } from "@/lib/run-request";

/**
 * Shown in place of a section whose data isn't cached; nothing is spent until the button is pressed. Every
 * paid load on a backlinks page is this one button, "Run" with its price, in a GET form, so no link carries
 * `run` and nothing can prefetch the paid call. With nothing else on the page it's the page's one job:
 * primary, and one press runs it. With stored numbers already showing, `missing` names what they don't
 * cover, and it stays secondary and asks in place. While the workspace can't spend, the button is off and
 * carries the reason the banner gives. On Free it's what Starter adds instead, as on the overview, since a
 * lookup would only be refused.
 */
export async function RunNeeded({
  what,
  target,
  costUsd,
  basePath,
  params,
  ttl,
  missing,
}: {
  what: string;
  target: string;
  costUsd: number;
  basePath: string;
  params: Record<string, string | undefined>;
  ttl: string;
  missing?: string;
}) {
  if (await onFreePlan()) return <PlanFeature module="backlinks" />;
  const refused = await spendRefusal();
  const { title, description } = loadPromptText(what, target, ttl, missing);
  const hidden = Object.entries({ ...params, run: "1" }).filter((e): e is [string, string] => !!e[1]);
  const first = !missing;
  return (
    <div className={first ? "panel flex flex-wrap items-center justify-between gap-3 px-4 py-4" : "mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3"}>
      <div className={first ? "min-w-0 flex-[1_1_16rem]" : "min-w-0 flex-[1_1_20rem]"}>
        <p className={first ? "text-[15px] font-medium" : "text-sm font-medium"}>{title}</p>
        <p className={first ? "mt-0.5 text-sm text-secondary" : "mt-0.5 max-w-[69ch] text-sm text-muted"}>{description}</p>
      </div>
      <form method="get" action={basePath}>
        {hidden.map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <SpendConfirm first={first} question={`Run ${what.charAt(0).toLowerCase()}${what.slice(1)} (${costLabel(costUsd)})?`} confirmLabel="Run" disabled={!!refused} title={refused}>
          Run ({costLabel(costUsd)})
        </SpendConfirm>
      </form>
    </div>
  );
}
