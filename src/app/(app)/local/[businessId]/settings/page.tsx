import { notFound } from "next/navigation";
import { NoProject } from "@/components/require-project";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { getCurrentProject } from "@/lib/projects";
import { BusinessTop, loadBusinessPage } from "@/modules/local/business-page";
import { GridSettingsForm, RemoveBusinessForm } from "@/modules/local/components/forms";

export const metadata = { title: "Local SEO settings" };

/** A business's grid and weekly schedule, and the way to stop tracking it. */
export default async function LocalSettingsPage({ params }: PageProps<"/local/[businessId]/settings">) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const page = await loadBusinessPage(project, (await params).businessId);
  if (!page) notFound();
  const { business, keywords, showUsd } = page;

  return (
    <>
      <BusinessTop page={page} resultsBelow={false} />
      <div className="grid items-start gap-4 @4xl/main:grid-cols-2">
        <Card>
          <CardHeader title="Grid and schedule" description="Centred on your listing. Changes apply from the next check; past checks keep their grid." />
          <CardBody>
            <GridSettingsForm projectId={project.id} businessId={business.id} gridSize={business.gridSize} radiusMiles={business.radiusMiles} scheduled={business.scheduled} keywords={keywords.length} showUsd={showUsd} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Listing" description={`Matched on Google's own id for this listing${business.cid ? ` (${business.cid})` : ""}, not its name.`} />
          <CardBody className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-secondary">Stop tracking deletes this business, its keywords and every check.</p>
            <RemoveBusinessForm projectId={project.id} businessId={business.id} title={business.title} />
          </CardBody>
        </Card>
      </div>
    </>
  );
}
