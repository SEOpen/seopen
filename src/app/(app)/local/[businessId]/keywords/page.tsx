import { notFound } from "next/navigation";
import { NoProject } from "@/components/require-project";
import { ActionForm } from "@/components/ui/action-form";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ConfirmSubmit } from "@/components/ui/confirm-submit";
import { EmptyState } from "@/components/ui/empty-state";
import { Section } from "@/components/ui/section";
import { getCurrentProject } from "@/lib/projects";
import { removeKeyword } from "@/modules/local/actions";
import { BusinessTop, loadBusinessPage } from "@/modules/local/business-page";
import { AddKeywordsForm } from "@/modules/local/components/forms";

export const metadata = { title: "Local SEO keywords" };

/** The searches a business is checked for: add them and remove them here. Their numbers are on Results. */
export default async function LocalKeywordsPage({ params }: PageProps<"/local/[businessId]/keywords">) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const page = await loadBusinessPage(project, (await params).businessId);
  if (!page) notFound();
  const { business, keywords } = page;

  return (
    <>
      <BusinessTop page={page} resultsBelow={false} />
      <div className="module-rail items-start">
        {keywords.length ? (
          <Section title="Tracked keywords" description={`Each is searched from every point of the ${business.gridSize}×${business.gridSize} grid at every check.`} className="mt-0">
            <ul className="panel divide-y divide-line-soft px-4">
              {keywords.map((k) => (
                <li key={k.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2 text-sm">
                  <span className="min-w-0 [overflow-wrap:anywhere]">{k.keyword}</span>
                  <ActionForm action={removeKeyword.bind(null, project.id, business.id, k.id)} align="end">
                    <ConfirmSubmit variant="ghost" question={`Remove “${k.keyword}” and its history?`} confirmLabel="Remove" aria-label={`Remove ${k.keyword}`}>
                      Remove
                    </ConfirmSubmit>
                  </ActionForm>
                </li>
              ))}
            </ul>
          </Section>
        ) : (
          <EmptyState
            title="No keywords yet"
            description={`Add the searches you want to win. Each keyword is searched on Google Maps from every point of the ${business.gridSize}×${business.gridSize} grid, as a phone would search it. Try the service and the city, the way customers search.`}
          />
        )}
        <Card>
          <CardHeader title="Add keywords" description="One per line or comma separated. Repeats are dropped." />
          <CardBody>
            <AddKeywordsForm projectId={project.id} businessId={business.id} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
