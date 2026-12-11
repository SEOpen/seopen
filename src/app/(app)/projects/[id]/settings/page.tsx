import { notFound } from "next/navigation";
import { addCompetitorsFromForm, archiveProject, removeCompetitor, saveProjectFromForm } from "@/app/actions/projects";
import { CompetitorForm } from "@/components/competitor-form";
import { DeleteProject } from "@/components/delete-project";
import { ProjectForm } from "@/components/project-form";
import { RestoreProject } from "@/components/restore-project";
import { BackLink } from "@/components/ui/back-link";
import { Button, ButtonLink } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { PageHeader } from "@/components/ui/page-header";
import { StatusLine } from "@/components/ui/status-line";
import { trackedPlaceName } from "@/lib/dataforseo/locations";
import { getProject, listCompetitors } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { rules } from "@/plan-policy/rules";
import { setIncludeBranded } from "@/modules/ai/actions";
import { SettingsTabs } from "./tabs";

export const metadata = { title: "Project settings" };

/** A project's own details, and archiving or deleting it. What it is connected to is the Connections tab; its Overview is /projects/[id]. */
export default async function ProjectSettingsPage({ params }: PageProps<"/projects/[id]/settings">) {
  const id = Number((await params).id);
  const project = Number.isInteger(id) ? await getProject(id) : null;
  if (!project) notFound();
  const comps = await listCompetitors(projectScope(project));
  const site = project.name === project.domain ? project.domain : `${project.name} · ${project.domain}`;

  return (
    <>
      {/* The trail above the title is empty for an archived project, which has no Overview: its way back is its place in the archived list. */}
      {project.archived && <BackLink href="/#archived">Archived projects</BackLink>}
      <PageHeader title="Project settings" description="This project's name, website and where its rankings are searched from, and where it is archived or deleted." />
      <SettingsTabs projectId={id} />
      <StatusLine items={[site, `Rankings are searched from ${trackedPlaceName(project)}`]} />
      {project.archived && (
        <div className="mb-6 max-w-2xl">
          <Callout title="This project is archived">
            Its data is kept and its checks are stopped.
            <div className="mt-3 flex">
              <RestoreProject projectId={id} name={project.name} />
            </div>
          </Callout>
        </div>
      )}
      <div className="module-rail max-w-2xl @5xl/main:max-w-5xl">
        <Card className="self-start">
          <CardHeader title="Details" />
          <CardBody>
            <ProjectForm action={saveProjectFromForm.bind(null, id)} project={project} submitLabel="Save" />
          </CardBody>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader
              title="Guided setup"
              description="Suggests competitors, keywords and AI prompts from the site and Google's data. You review it before anything changes."
            />
            <CardBody>
              <ButtonLink href={`/projects/${id}/setup`} prefetch={false} variant="secondary" size="sm">
                Open guided setup
              </ButtonLink>
            </CardBody>
          </Card>
          {project.archived ? (
            // Competitors (/competitors) is the list's home, but it shows the project in hand, which an archived project can't be. So its list stays editable here.
            <Card>
              <CardHeader title="Competitors" description="Used for gap analysis, share of voice and AI visibility." />
              <CardBody className="flex flex-col gap-3">
                <ul className="flex flex-col divide-y divide-line text-sm">
                  {comps.map((d) => (
                    <li key={d} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{d}</span>
                      <form action={removeCompetitor.bind(null, id, d)} className="shrink-0">
                        <Button variant="ghost" size="sm" type="submit" aria-label={`Remove ${d}`}>
                          Remove
                        </Button>
                      </form>
                    </li>
                  ))}
                  {!comps.length && <li className="py-1.5 text-muted">None yet</li>}
                </ul>
                <CompetitorForm action={addCompetitorsFromForm.bind(null, id)} />
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardBody className="flex flex-wrap items-center justify-between gap-3 text-sm">
                <div className="min-w-0 flex-[1_1_14rem]">
                  <h2 className="text-[15px] font-medium">Competitors</h2>
                  <p className="mt-0.5 text-[13px] text-muted">
                    {comps.length === 0 ? "None yet." : `${comps.length} on this project's list.`} Used for gap analysis, share of voice and AI visibility. They are added and removed on Competitors.
                  </p>
                </div>
                <ButtonLink href="/competitors" variant="secondary" size="sm">
                  {comps.length ? "Manage competitors" : "Add competitors"}
                </ButtonLink>
              </CardBody>
            </Card>
          )}
          <Card>
            <CardHeader
              title="AI visibility"
              description="A branded prompt names your brand, so its answers name you almost by definition. Left out by default."
            />
            <CardBody className="flex flex-wrap items-center justify-between gap-3 text-sm">
              <span>
                Branded prompts are <b>{project.aiIncludeBranded ? "counted" : "left out"}</b>
              </span>
              {/* The action takes the next value bound to it, not a form field, so this stays a button: a Toggle would post a field the action doesn't read. */}
              <form action={setIncludeBranded.bind(null, id, !project.aiIncludeBranded)}>
                <Button variant="secondary" size="sm" type="submit">
                  {project.aiIncludeBranded ? "Leave out" : "Count them"}
                </Button>
              </form>
            </CardBody>
          </Card>
          {project.archived ? (
            <Card id="delete" className="scroll-mt-20">
              <CardHeader
                title={`Delete ${project.name}`}
                description="Permanently deletes this project and all its keywords, rankings, audits, AI answers and Local SEO data. This can't be undone. Your spend history stays."
              />
              <CardBody>
                <DeleteProject projectId={id} />
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardHeader title="Archive project" description={`Stops this project's checks and keeps its data. You can restore it later${rules.hasPlans ? ", if your plan has room for it" : ""}.`} />
              <CardBody>
                <form action={archiveProject.bind(null, id)}>
                  {/* It can be restored, so it asks without being a danger button. */}
                  <ConfirmSubmit size="md" question={`Archive ${project.name}?`} confirmLabel="Archive">
                    Archive project
                  </ConfirmSubmit>
                </form>
              </CardBody>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
