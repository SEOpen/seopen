import { NoProject } from "@/components/require-project";
import { ActionForm } from "@/components/ui/action-form";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { checkIndexingNow } from "@/modules/indexing/actions";
import { indexingView } from "@/modules/indexing/data";
import { IndexNowPanel } from "@/modules/indexing/ui/indexnow-panel";
import { IndexingTabs } from "@/modules/indexing/ui/tabs";

export const metadata = { title: "IndexNow · Indexing" };

/** IndexNow on its own page: it needs no Google account, so it never waits behind the connect panel. */
export default async function IndexNowPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const [view, timeZone] = await Promise.all([indexingView(projectScope(project)), currentTimeZone()]);

  return (
    <>
      <PageHeader
        title="IndexNow"
        description={`Tells Bing and other search engines when a page on ${project.domain} is new or changed. It needs no Google account.`}
        actions={
          <ActionForm action={checkIndexingNow.bind(null, project.id)} align="end">
            <Button type="submit" variant="secondary" size="sm">
              Check now
            </Button>
          </ActionForm>
        }
      />
      <IndexingTabs />
      <IndexNowPanel projectId={project.id} domain={project.domain} view={view} timeZone={timeZone} />
    </>
  );
}
