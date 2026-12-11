import pLimit from "p-limit";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { StatusLine } from "@/components/ui/status-line";
import { lockedProjectIds, limitsFor } from "@/lib/billing/gates";
import { loadBillingWorkspace } from "@/lib/billing/workspace";
import type { Project } from "@/lib/projects";
import { currentTimeZone, workspaceScope } from "@/lib/workspace/current";
import { SCORE_HELP } from "@/modules/audit/score";
import { loadFailures, loadModules, withFailures } from "./dashboard-load";
import { ProjectBoard } from "./project-board";
import { boardSentence, summarize, worstClause, type ProjectSummary } from "./project-summary";

/**
 * Projects loading at once. Each runs every module's loader against a pool of five connections, and a
 * loader has five seconds from the moment it starts, so too many together would time each other out.
 */
const AT_ONCE = 2;

/**
 * What each of a card's figures counts, by the figure's id (`projectFigures`, project-summary.ts), for
 * the button beside its label. Clicks has none: the caption under it says the days it covers. The
 * wording follows each module's own page (src/modules/ai/brief.ts, src/modules/audit/score.ts).
 */
const FIGURE_HELP: Record<string, string> = {
  "page-one": "How many of the keywords in the latest rank check were in Google's top 10.",
  cited: "How many of the latest answers link to a source on your site. An answer is one tracked prompt asked on one assistant, and one that failed is left out.",
  health: SCORE_HELP,
  sessions: "Sessions that arrived from organic search, from the project's Analytics source, over the days in the caption.",
  backlinks: "Links to this site from other sites, as counted in the latest stored backlink snapshot.",
};

/** The summary with each figure's help attached. The figures themselves, and which show, stay as `summarize` made them. */
const withHelp = (s: ProjectSummary): ProjectSummary => ({ ...s, figures: s.figures.map((f) => (FIGURE_HELP[f.id] ? { ...f, help: FIGURE_HELP[f.id] } : f)) });

/** The home page with two or more projects: one card per project, every project compared on the same six numbers. */
export async function AllProjects({ projects }: { projects: Project[] }) {
  const ws = await loadBillingWorkspace((await workspaceScope()).workspaceId);
  const limit = limitsFor(ws).projects;
  const locked = lockedProjectIds(ws, projects);
  const queue = pLimit(AT_ONCE);
  // First, and once for every project: a few short queries, so they don't queue behind the loaders' five seconds.
  const failures = await loadFailures(projects, await currentTimeZone());
  const loaded = await Promise.all(projects.map((p) => queue(async () => ({ project: p, results: withFailures(await loadModules(p), failures.get(p.id)) }))));
  const board = loaded.map(({ project: p, results }) => ({ id: p.id, name: p.name, domain: p.domain, locked: locked.has(p.id), summary: withHelp(summarize(results)) }));
  const sentence = boardSentence(board.map((b, i) => ({ name: b.name, summary: b.summary, worstClause: worstClause(loaded[i].results) })));
  return (
    <>
      <PageHeader
        title="All projects"
        description="Every project in this workspace, side by side on the same six numbers."
        actions={
          <ButtonLink href="/projects/new" variant="secondary">
            New project
          </ButtonLink>
        }
      />
      <StatusLine items={[Number.isFinite(limit) ? `${projects.length} of ${limit} projects on your plan` : `${projects.length} projects`]} />
      <Briefing sentence={sentence} className="mb-5" />
      <ProjectBoard projects={board} />
    </>
  );
}
