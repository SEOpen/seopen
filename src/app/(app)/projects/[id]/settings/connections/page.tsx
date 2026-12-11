import { notFound } from "next/navigation";
import { BackLink } from "@/components/ui/back-link";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { getProject } from "@/lib/projects";
import { currentTimeZone } from "@/lib/workspace/current";
import { AnalyticsSourceCards } from "@/modules/analytics-source/ui/source-cards";
import { analyticsFailures, searchConsoleFailures } from "@/modules/google/failure";
import { propertyName } from "@/modules/google/matching";
import { GoogleConnectionCards } from "@/modules/google/ui/connection-cards";
import { SyncStatus } from "@/modules/google/ui/status";
import { readFailures } from "../../../../dashboard-load";
import { Integration } from "../integration";
import { SettingsTabs } from "../tabs";

export const metadata = { title: "Connections · Project settings" };

/**
 * What a project reads from outside: its Google account and properties, its Analytics source, and how
 * their syncs are doing. These cards used to sit at the bottom of Search Console and Analytics. A
 * connect still comes back to those pages (the callbacks send the browser to /gsc and /analytics),
 * which say how it went and link here.
 */
export default async function ProjectConnectionsPage({ params }: PageProps<"/projects/[id]/settings/connections">) {
  const id = Number((await params).id);
  const project = Number.isInteger(id) ? await getProject(id) : null;
  if (!project) notFound();
  const timeZone = await currentTimeZone();
  const [searchFailure, analyticsFailure] = await Promise.all([
    // A failed read of these can't be what takes the page down.
    readFailures("Search Console", () => searchConsoleFailures([project], timeZone)),
    readFailures("Analytics", () => analyticsFailures([project], timeZone)),
  ]);
  const analytics = project.umamiSite ? `Umami website ${project.umamiSite}` : project.plausibleSite ? `Plausible site ${project.plausibleSite}` : project.posthogProject ? `PostHog project ${project.posthogProject}` : project.ga4Property ? propertyName(project.ga4Property) : null;

  return (
    <>
      {/* The trail above the title is empty for an archived project, which has no Overview: its way back is its place in the archived list. */}
      {project.archived && <BackLink href="/#archived">Archived projects</BackLink>}
      <PageHeader title="Connections" description={`The Google account and the analytics source ${project.name} reads its search and traffic numbers from.`} />
      <SettingsTabs projectId={id} />
      {project.archived && (
        <div className="mb-6 max-w-2xl">
          <Callout title="This project is archived">Its syncs are stopped and its connections can&apos;t be changed. Restore it on the Project tab to set them up again.</Callout>
        </div>
      )}
      <div className="flex max-w-5xl flex-col gap-6">
        <Card className="max-w-2xl">
          <CardHeader title="Integrations" description="What this project reads right now." />
          <CardBody>
            <dl className="grid gap-2 text-sm">
              {/* An archived project's cards aren't on the page, so the same words stand without a link. */}
              <Integration name="Search Console" connected={project.gscProperty ? propertyName(project.gscProperty) : null} connectHref={project.archived ? null : "#google"} reconnect={searchFailure.get(id)?.kind === "reconnect"} />
              <Integration name="Analytics" connected={analytics} connectHref={project.archived ? null : "#analytics-sources"} reconnect={analyticsFailure.get(id)?.kind === "reconnect"} />
            </dl>
          </CardBody>
        </Card>
        {!project.archived && (
          <>
            <SyncStatus project={project} />
            <GoogleConnectionCards currentProjectId={project.id} />
          </>
        )}
      </div>
      {!project.archived && (
        <div id="analytics-sources" className="max-w-5xl scroll-mt-4">
          <Section title="Analytics source" description="Where this project's organic sessions come from. It uses one at a time: GA4, picked in Properties above, or one of these. Picking another replaces the one in use and clears its stored numbers.">
            <div className="flex flex-col gap-6">
              <AnalyticsSourceCards project={project} />
            </div>
          </Section>
        </div>
      )}
    </>
  );
}
