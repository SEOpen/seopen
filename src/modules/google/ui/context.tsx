import type { ReactNode } from "react";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView, type FigureData } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentProject, type Project } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { CONNECTIONS_LABEL, connectionsHref } from "@/modules/analytics-source/links";
import { ConnectionsLink } from "@/modules/analytics-source/ui/connections-link";
import { gscDataRange } from "../data";
import type { Periods } from "../windowing";
import { parsePeriod, periodsFor, type PeriodChoice } from "./period";
import { getConnection, GoogleReturnNotice, GscStatus, GscTabs, isUsable, type Connection } from "./status";

export type SP = Record<string, string | string[] | undefined>;

/** A page's own title and its one sentence, so the page that stands in for it (connect, pick a property, wait for a sync) is still that page. */
export interface GscHeader {
  title: string;
  description: string;
}

const SEARCH_CONSOLE: GscHeader = { title: "Search Console", description: "How your site does in Google Search: clicks, impressions, click-through rate and position over time." };

export type GscContext =
  | { ready: false; view: ReactNode }
  | { ready: true; project: Project & { gscProperty: string }; connection: Connection; choice: PeriodChoice; periods: Periods; data: { first: string; last: string } };

/**
 * Resolves the current project, connection, mapping and stored date range for a Search Console
 * page. When something is missing, `view` is the page to show instead (connect, map, wait for sync).
 */
export async function gscContext(sp: SP, page: GscHeader = SEARCH_CONSOLE): Promise<GscContext> {
  const base = await gscPropertyContext(sp, page, <GscTabs />);
  if (!base.ready) return base;
  const { project, connection, header } = base;
  const data = await gscDataRange(projectScope(project));
  if (!data) {
    return {
      ready: false,
      view: (
        <>
          {header}
          <GscTabs />
          <GoogleReturnNotice connection={connection} sp={sp} projectId={project.id} />
          {/* A first sync shows here as it runs; its own card, with Sync now, is in Settings > Connections. */}
          <GscStatus project={project} />
          <EmptyState title="No Search Console data yet" description="The first sync pulls the last few days, then backfills history in the background. This page fills in once it has." />
        </>
      ),
    };
  }
  const choice = parsePeriod(sp);
  return { ready: true, project, connection, choice, periods: periodsFor(choice, data), data };
}

/**
 * What a page that reads Search Console shows before Google is connected. The connect card itself is
 * in Settings > Connections; a workspace that only has to sign in can do it from here in one click.
 */
function ConnectGoogle({ connection, project }: { connection: Connection; project: Project }) {
  const settings = (
    <>
      The connection is set up in <ConnectionsLink projectId={project.id} anchor="google" />.
    </>
  );
  if (connection.state === "not_configured") {
    return (
      <EmptyState
        title="Google sign-in isn't set up on this copy"
        description="This copy of SEOpen has no Google OAuth client yet, so nothing can connect to Search Console. The Google card says what to add."
        action={
          <ButtonLink href={connectionsHref(project.id, "google")} prefetch={false} variant="secondary">
            Open {CONNECTIONS_LABEL}
          </ButtonLink>
        }
      />
    );
  }
  const again = connection.state === "reauth";
  return (
    <EmptyState
      title={again ? "Reconnect Google to keep this page up to date" : "Connect Search Console to see this page"}
      description={
        <>
          {again
            ? `Google rejected the stored sign-in for ${connection.account.email}, so syncs are paused until you reconnect.`
            : "Search Console is Google's free report of the searches that show your site and the clicks they bring. One sign-in connects it and Google Analytics, and SEOpen can only read them."}{" "}
          {settings}
        </>
      }
      action={
        <ButtonLink href="/api/google/connect" prefetch={false}>
          {again ? "Reconnect Google" : "Connect Search Console and Analytics"}
        </ButtonLink>
      }
    />
  );
}

/**
 * Like gscContext, for pages that need a connected, mapped project but no synced data. `tabs` is the
 * page's own tab row, kept above the connect and pick-a-property states so a sibling page that needs no
 * Google account (IndexNow) stays in reach.
 */
export async function gscPropertyContext(
  sp: SP,
  page: GscHeader = SEARCH_CONSOLE,
  tabs: ReactNode = null,
): Promise<{ ready: false; view: ReactNode } | { ready: true; project: Project & { gscProperty: string }; connection: Connection; header: ReactNode }> {
  const project = await getCurrentProject();
  if (!project) return { ready: false, view: <NoProject /> };
  const connection = await getConnection();
  const header = <PageHeader title={page.title} description={page.description} />;
  const notice = <GoogleReturnNotice connection={connection} sp={sp} projectId={project.id} />;

  if (!isUsable(connection)) {
    return {
      ready: false,
      view: (
        <>
          {header}
          {tabs}
          {notice}
          <ConnectGoogle connection={connection} project={project} />
        </>
      ),
    };
  }
  if (!project.gscProperty) {
    return {
      ready: false,
      view: (
        <>
          {header}
          {tabs}
          {notice}
          <EmptyState
            title={`No Search Console property picked for ${project.name}`}
            description="Google is connected. Pick which Search Console property this project reads, and its first sync starts."
            action={
              <ButtonLink href={connectionsHref(project.id, "properties")} prefetch={false}>
                Pick a property
              </ButtonLink>
            }
          />
        </>
      ),
    };
  }
  return { ready: true, project: { ...project, gscProperty: project.gscProperty }, connection, header };
}

/** The sentence and its figures. A page with nothing to count yet has the sentence alone. */
export function GscBriefing({ sentence, figures }: { sentence: string; figures: FigureData[] }) {
  return (
    <Briefing sentence={sentence}>
      {figures.length > 0
        ? figures.map((f) => (
            <FigureView key={f.id} data={f} />
          ))
        : null}
    </Briefing>
  );
}
