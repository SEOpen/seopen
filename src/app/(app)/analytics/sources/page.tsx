import { NoProject } from "@/components/require-project";
import { Badge } from "@/components/ui/badge";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { getCurrentProject } from "@/lib/projects";
import { currentWorkspace } from "@/lib/workspace/current";
import { CONNECTIONS_LABEL, connectionsHref, type ConnectionsAnchor } from "@/modules/analytics-source/links";
import { AnalyticsTabs } from "@/modules/analytics-source/ui/analytics-tabs";
import { ConnectionsLink } from "@/modules/analytics-source/ui/connections-link";
import { propertyName } from "@/modules/google/matching";
import { getConnection } from "@/modules/google/ui/status";
import { plausibleOpen } from "@/modules/plausible/gate";
import { getPlausibleConnection } from "@/modules/plausible/ui/panel";
import { getPosthogConnection, posthogProjectName } from "@/modules/posthog/ui/panel";
import { umamiOpen } from "@/modules/umami/gate";
import { getUmamiConnection, umamiSiteName } from "@/modules/umami/ui/panel";

export const metadata = { title: "Sources · Analytics" };

interface SourceRow {
  name: string;
  what: string;
  anchor: ConnectionsAnchor;
  /** What this project reads from it, when it is the one in use. */
  using: string | null;
  account: "connected" | "reconnect" | "none";
}

const account = (state: string): SourceRow["account"] => (state === "connected" || state === "fixtures" ? "connected" : state === "reauth" ? "reconnect" : "none");

/**
 * Which Analytics source the project reads, among the ones this workspace is offered. It changes
 * nothing itself: each source's card, and the sync card, are in the project's Settings > Connections.
 */
export default async function AnalyticsSourcesPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const [google, posthog, plausible, umami, workspace] = await Promise.all([getConnection(), getPosthogConnection(), getPlausibleConnection(), getUmamiConnection(), currentWorkspace()]);
  // The same order the Analytics page reads them in: a project uses one source at a time.
  const onUmami = !!project.umamiSite;
  const onPlausible = !onUmami && !!project.plausibleSite;
  const onPosthog = !onUmami && !onPlausible && !!project.posthogProject;
  const onGa4 = !onUmami && !onPlausible && !onPosthog && !!project.ga4Property;
  const [posthogName, umamiName] = await Promise.all([onPosthog ? posthogProjectName(project) : null, onUmami ? umamiSiteName(project) : null]);
  const rows: SourceRow[] = [
    {
      name: "Google Analytics (GA4)",
      what: "Organic sessions, key events and revenue per landing page. It shares one Google sign-in with Search Console.",
      // The property picker is only on the page once Google is connected; before that the Google card is the place.
      anchor: account(google.state) === "connected" ? "properties" : "google",
      using: onGa4 ? propertyName(project.ga4Property!) : null,
      account: account(google.state),
    },
    { name: "PostHog", what: "Organic search sessions per landing page from PostHog web analytics.", anchor: "posthog", using: onPosthog ? (posthogName ?? `Project ${project.posthogProject}`) : null, account: account(posthog.state) },
    // Plausible and Umami are listed where they're open, and for a project that is still on one.
    ...(plausibleOpen(workspace) || onPlausible ? [{ name: "Plausible", what: "Visits from search per landing page from Plausible Cloud.", anchor: "plausible" as const, using: onPlausible ? project.plausibleSite : null, account: account(plausible.state) }] : []),
    ...(umamiOpen(workspace) || onUmami ? [{ name: "Umami", what: "Visits from search per landing page from Umami Cloud or your own Umami server.", anchor: "umami" as const, using: onUmami ? (umamiName ?? `Website ${project.umamiSite}`) : null, account: account(umami.state) }] : []),
  ];
  const inUse = rows.find((r) => r.using);

  return (
    <>
      <PageHeader title="Analytics sources" description="Which analytics tool this project's organic sessions come from. A project reads one at a time." />
      <AnalyticsTabs />
      <Briefing sentence={inUse ? `${project.name} reads its organic sessions from ${inUse.name}: ${inUse.using}.` : `${project.name} has no analytics source yet. Pick one of these and its first sync starts.`} />
      <Section
        title="Sources"
        className="mt-6"
        description={`Connecting an account, picking what this project reads and stopping a source are all in ${CONNECTIONS_LABEL}. Picking another source replaces the one in use and clears its stored numbers.`}
        actions={
          <ButtonLink href={connectionsHref(project.id)} prefetch={false} variant="secondary" size="sm">
            Open {CONNECTIONS_LABEL}
          </ButtonLink>
        }
      >
        <ul className="panel divide-y divide-line-soft text-sm">
          {rows.map((r) => (
            <li key={r.name} className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-3">
              <div className="min-w-0 flex-[1_1_18rem]">
                <p className="font-medium">{r.name}</p>
                <p className="mt-0.5 text-xs text-muted">{r.what}</p>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {r.using ? <Badge tone="accent">In use</Badge> : r.account === "connected" ? <Badge tone="good">Connected, not used here</Badge> : r.account === "none" ? <Badge>Not connected</Badge> : null}
                {r.account === "reconnect" && <Badge tone="bad">Reconnect needed</Badge>}
                {r.using && <span className="[overflow-wrap:anywhere] text-secondary">{r.using}</span>}
                <ConnectionsLink projectId={project.id} anchor={r.anchor}>
                  {r.account === "reconnect" ? "Reconnect" : r.using ? "Change" : r.account === "connected" ? "Use for this project" : "Connect"}
                </ConnectionsLink>
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
