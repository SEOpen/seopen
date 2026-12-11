import { NoProject } from "@/components/require-project";
import { PageHeader } from "@/components/ui/page-header";
import { StatusLine } from "@/components/ui/status-line";
import { jobRhythmWords } from "@/lib/job-schedule";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { checkIndexingNow } from "@/modules/indexing/actions";
import { indexingView } from "@/modules/indexing/data";
import { CheckIndexingNow } from "@/modules/indexing/ui/check-now";
import { IndexNowPanel } from "@/modules/indexing/ui/indexnow-panel";
import { IndexingTabs } from "@/modules/indexing/ui/tabs";

export const metadata = { title: "IndexNow · Indexing" };

/** IndexNow on its own page: it needs no Google account, so it never waits behind the connect panel. */
export default async function IndexNowPage() {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const [view, timeZone] = await Promise.all([indexingView(projectScope(project)), currentTimeZone()]);

  // "Every 4 hours", from the one schedule map the worker's cron line is held to.
  const every = jobRhythmWords("indexing.sync", timeZone).toLowerCase();

  return (
    <>
      <PageHeader title="IndexNow" description="Tells Bing and other search engines when a page on your site is new or changed, so they crawl it within hours." actions={<CheckIndexingNow action={checkIndexingNow.bind(null, project.id)} every={every} />} />
      <IndexingTabs />
      <StatusLine items={[project.domain, "Needs no Google account", `New and changed pages are sent ${every}, once IndexNow is on`]} />
      <IndexNowPanel projectId={project.id} domain={project.domain} view={view} timeZone={timeZone} />
    </>
  );
}
