import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ToggleForm } from "@/components/ui/toggle-form";
import { db } from "@/db";
import { users } from "@/db/schema";
import { requireSession } from "@/lib/auth/session";
import { formatDateTime, formatNumber } from "@/lib/format";
import { getProject } from "@/lib/projects";
import { recapOpen } from "@/lib/recap/gate";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone, currentWorkspace } from "@/lib/workspace/current";
import { setAlertRule } from "@/modules/alerts/actions";
import { listAlerts } from "@/modules/alerts/queries";
import { ruleStates } from "@/modules/alerts/record";
import { RULES } from "@/modules/alerts/rules";

export const metadata = { title: "Alerts" };

/** How many alerts the history shows, newest first. */
const HISTORY = 100;

/** What reaches this person's inbox, in a sentence. */
function emailLine(open: boolean, me: { recap: boolean; alerts: boolean } | undefined): string {
  if (!open) return "Alert emails come with the weekly recap, which this workspace's plan doesn't have yet. Alerts still show here.";
  if (!me?.recap) return "Alert emails go to people who get the weekly recap. Yours is off, so they show here only. Turn it on in Settings.";
  if (!me.alerts) return "You turned alert emails off in Settings, so they show here only.";
  return "They're emailed to you and anyone else in the workspace who gets the weekly recap: at most one email a day per project, sooner for a broken page or a blocked crawler.";
}

/** Every alert a project's rules found, then the rules, each on or off. */
export default async function AlertsPage({ params }: PageProps<"/projects/[id]/alerts">) {
  const id = Number((await params).id);
  const project = Number.isInteger(id) ? await getProject(id) : null;
  if (!project || project.archived) notFound();
  const scope = projectScope(project);
  const [user, workspace, timeZone, rules, history] = await Promise.all([requireSession(), currentWorkspace(), currentTimeZone(), ruleStates(scope), listAlerts(scope, { limit: HISTORY })]);
  const [me] = await db.select({ recap: users.weeklyRecap, alerts: users.alertEmails }).from(users).where(eq(users.id, user.id));
  const open = history.filter((a) => !a.resolvedAt).length;

  return (
    <>
      <PageHeader
        title="Alerts"
        description={`Problems on ${project.domain} found when a site audit crawl or a rank check finishes: a page with clicks that broke, a search crawler newly blocked, or a tracked keyword out of the top 10.`}
      />
      {/* What happened beside what's watched for, where there's room. */}
      <div className="grid items-start gap-4 @5xl/main:grid-cols-[minmax(0,1fr)_26rem]">
      <Section
        title="History"
        className="mt-0"
        description={history.length ? `${formatNumber(open)} open. ${history.length === HISTORY ? `The latest ${HISTORY}, newest first.` : "Newest first."} An alert closes when a later check finds it fixed.` : undefined}
      >
        {history.length ? (
          <ul className="panel divide-y divide-line-soft">
            {history.map((a) => (
              <li key={a.id} id={`alert-${a.id}`} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 [overflow-wrap:anywhere]">
                <div className="min-w-0 max-w-xl">
                  {/* The title is the one way in: it opens the screen the alert is about. The chip beside it is only the alert's state. */}
                  <p className="text-sm font-medium">
                    <Link
                      href={`/projects/${project.id}/alerts/${a.id}`}
                      prefetch={false}
                      className="rounded-sm underline decoration-line underline-offset-3 hover:decoration-fg focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      {a.title}
                    </Link>
                  </p>
                  {a.detail && <p className="text-sm text-secondary">{a.detail}</p>}
                  <p className="mt-1 text-xs text-secondary">
                    {a.source}, found {formatDateTime(a.detectedAt, timeZone)}
                    {a.resolvedAt ? `. Fixed by ${formatDateTime(a.resolvedAt, timeZone)}` : ""}
                    {a.emailedAt ? `. Emailed ${formatDateTime(a.emailedAt, timeZone)}` : ""}
                  </p>
                </div>
                <Badge tone={a.resolvedAt ? "neutral" : a.urgent ? "bad" : "warn"} className="shrink-0">
                  {a.resolvedAt ? "Fixed" : "Open"}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            title="No alerts yet"
            description="An alert shows here when a site audit crawl finds a page with Search Console clicks broken or a search crawler newly blocked, or a rank check finds a tracked keyword out of the top 10."
            action={
              <ButtonLink href="#rules" variant="secondary" size="sm">
                See the rules
              </ButtonLink>
            }
          />
        )}
      </Section>
      <Card id="rules" className="scroll-mt-20">
        <CardHeader title="Rules" description="Each rule is on unless you turn it off. Turning one off stops new alerts; the history stays." />
        <ul className="divide-y divide-line-soft">
          {rules.map(({ rule, enabled }) => {
            const info = RULES[rule];
            return (
              <li key={rule} className="px-4 py-3">
                <ToggleForm
                  action={setAlertRule.bind(null, project.id, rule, !enabled)}
                  on={enabled}
                  label={
                    <>
                      {info.label}
                      {info.urgent && <span className="ml-2 text-xs font-normal text-secondary">Urgent: emails at once</span>}
                    </>
                  }
                  hint={info.description}
                />
              </li>
            );
          })}
        </ul>
        <CardBody className="border-t border-line-soft text-xs text-muted">{emailLine(recapOpen(workspace), me)}</CardBody>
      </Card>
      </div>
    </>
  );
}
