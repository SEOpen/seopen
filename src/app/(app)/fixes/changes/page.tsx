import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { canSeeFixReports } from "@/lib/billing/gates";
import { loadBillingWorkspace } from "@/lib/billing/workspace";
import { formatNumber } from "@/lib/format";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { FixRow } from "@/modules/fixes/components/fix-row";
import { FixesStatus, FixesTabs, ReportsLocked, SearchConsoleNotice } from "@/modules/fixes/components/frame";
import { googleAiFigures } from "@/modules/fixes/google-ai";
import { LogChangeForm } from "@/modules/fixes/log-change-form";
import { loggedChanges } from "@/modules/fixes/queries";
import { organicVisits } from "@/modules/fixes/visits";

export const metadata = { title: "Logged changes" };

/** Changes made without a fix on the list: the ones logged so far, and the form that logs another. */
export default async function LoggedChangesPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);
  const [logged, billing, timeZone] = await Promise.all([loggedChanges(scope), loadBillingWorkspace(project.workspaceId), currentTimeZone()]);
  const reports = canSeeFixReports(billing);
  const [visits, ai] = reports ? await Promise.all([organicVisits(scope, logged.rows), googleAiFigures(scope, logged.rows)]) : [null, null];
  const sentence = logged.total ? `${formatNumber(logged.total)} ${logged.total === 1 ? "change has" : "changes have"} been logged on ${project.domain}.` : `No changes have been logged on ${project.domain} yet.`;

  return (
    <>
      <PageHeader title="Logged changes" description="Changes made without a fix on the list, such as a title rewritten by hand, checked on the live page and measured like a fix." />
      <FixesTabs />
      <FixesStatus searchConsole={!!project.gscProperty} timeZone={timeZone} />
      <SearchConsoleNotice connected={!!project.gscProperty} />
      <Briefing sentence={sentence} />
      {!reports && logged.total > 0 && <ReportsLocked />}

      <div className="module-rail mt-8 items-start">
        <Section title="Changes" description={logged.total > logged.rows.length ? `The newest ${formatNumber(logged.rows.length)}, of ${formatNumber(logged.total)}. Open a row for the details.` : logged.rows.length ? "Newest first. Open a row for the details." : undefined} className="mt-0">
          {logged.rows.length ? (
            <ul className="divide-y divide-line-soft border-y border-line-soft">
              {logged.rows.map((f) => (
                <FixRow key={f.id} fix={f} projectId={project.id} reports={reports} visits={visits?.visits.get(f.id)} visitsSource={visits?.source ?? "plausible"} ai={ai?.get(f.id)} timeZone={timeZone} />
              ))}
            </ul>
          ) : (
            <EmptyState level={3} title="Nothing logged yet" description="Log a change you made by hand with the form on this page, or let your agent log its own with record_change. SEOpen looks for it on the live page, then compares the page's clicks before and after." />
          )}
        </Section>
        {/* The header's Log a change on the first tab lands here. */}
        <Card id="log-a-change" className="scroll-mt-6">
          <CardHeader title="Log a change" description="For a change with no fix on the list." />
          <CardBody>
            <LogChangeForm projectId={project.id} domain={project.domain} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
