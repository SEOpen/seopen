import { NoProject } from "@/components/require-project";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatusLine } from "@/components/ui/status-line";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { readAccessReport } from "@/modules/audit/access";
import { crawlLine } from "@/modules/audit/brief";
import { AccessPanel } from "@/modules/audit/components/access-panel";
import { AuditTabs, first } from "@/modules/audit/components/bits";
import { CrawlRun } from "@/modules/audit/components/crawl-run";
import { resolveCrawl } from "@/modules/audit/queries";

export const metadata = { title: "Crawler access" };

/** What robots.txt and the server let search and AI crawlers do, as the newest crawl found it. */
export default async function AccessPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);
  const crawlParam = first((await searchParams).crawl);
  const [{ crawl }, timeZone] = await Promise.all([resolveCrawl(scope, crawlParam), currentTimeZone()]);
  const access = crawl ? readAccessReport(crawl.summary) : null;

  return (
    <>
      <PageHeader title="Crawler access" description={`Which search and AI crawlers robots.txt and the server let into ${project.domain}, and which they turn away.`} />
      <AuditTabs />
      {crawl && <StatusLine items={[crawlLine(crawl, timeZone), "Checked when the crawl finished"]} />}
      <CrawlRun scope={scope} />
      {access ? (
        <AccessPanel report={access} timeZone={timeZone} />
      ) : crawl ? (
        <EmptyState title="This crawl has no access check" description="This crawl is from before the access checks existed, or they could not run when it finished. The next crawl tests robots.txt and fetches pages as each crawler." action={<ButtonLink href="/audit/crawls">New crawl</ButtonLink>} />
      ) : (
        <EmptyState title="No finished crawl yet" description="After a crawl, this page lists each search and AI crawler with whether robots.txt allows it, and what the server answers when a page is fetched as that crawler." action={<ButtonLink href="/audit/crawls">Start a crawl</ButtonLink>} />
      )}
    </>
  );
}
