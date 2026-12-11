import { CircleHelp, Wrench } from "lucide-react";
import { notFound } from "next/navigation";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { ButtonLink } from "@/components/ui/button";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { crawlLine, filledColumns, issueFigures, issueSentence } from "@/modules/audit/brief";
import { AuditTabs, SeverityBadge, first, qs } from "@/modules/audit/components/bits";
import { CrawlRun } from "@/modules/audit/components/crawl-run";
import { issueDetailRows, resolveCrawl } from "@/modules/audit/queries";
import { CATEGORIES, issueDef, type Category } from "@/modules/audit/taxonomy";
import { TRACKED_AUDIT_CODES } from "@/modules/fixes/catalog";

export async function generateMetadata({ params }: PageProps<"/audit/issues/[code]">) {
  const def = issueDef((await params).code);
  return { title: def?.title ?? "Issue" };
}

/** The checks about whether Google can reach and index a page, where asking Google about one URL is the next step. */
const INSPECTABLE: ReadonlySet<Category> = new Set(["crawlability", "indexability", "access"]);

export default async function IssuePage({ params, searchParams }: PageProps<"/audit/issues/[code]">) {
  const { code } = await params;
  const def = issueDef(code);
  if (!def) notFound();
  const project = await getCurrentProject();
  if (!project) return <NoProject />;
  const scope = projectScope(project);

  const crawlParam = first((await searchParams).crawl);
  const [{ crawl, previous }, timeZone] = await Promise.all([resolveCrawl(scope, crawlParam), currentTimeZone()]);
  const rows = crawl ? await issueDetailRows(crawl, previous, code) : [];
  const newCount = rows.filter((r) => r.isNew).length;
  // A site-wide check is filed under an address that isn't a page, so only real pages get the link to URL inspection.
  const inspect = INSPECTABLE.has(def.category) && !def.site;
  const tableRows = rows.map((r) => ({ ...r, isNewLabel: r.isNew ? "New" : null, ...(inspect ? { inspect: "Inspect" } : {}) }));
  // Only the checks Fixes tracks make a fix; the rest are fixed by hand and found gone by the next crawl.
  const tracked = TRACKED_AUDIT_CODES.has(code);

  return (
    <>
      {/* The trail above the title already leads back to Issues. */}
      <PageHeader
        title={def.title}
        description={`The URLs on ${project.domain} that failed this check, with why it matters and how to fix it.`}
        actions={tracked && rows.length > 0 && <ButtonLink href={`/fixes${qs({ code })}`}>Open its fixes</ButtonLink>}
      />
      <AuditTabs />
      <StatusLine items={[<SeverityBadge key="severity" severity={def.severity} />, CATEGORIES[def.category], crawl && crawlLine(crawl, timeZone)]} />
      <CrawlRun scope={scope} />
      {crawl && (
        <Briefing sentence={issueSentence(rows.length, newCount, previous, crawl, timeZone)}>
          {issueFigures(rows.length, newCount, previous, crawl, timeZone).map((f) => (
            <FigureView key={f.id} data={f} />
          ))}
        </Briefing>
      )}
      <div className="my-4 grid gap-4 @2xl/main:grid-cols-2">
        <Panel title="Why it matters" icon={CircleHelp}>
          <p className="max-w-[69ch] text-sm text-secondary">{def.why}</p>
        </Panel>
        <Panel title="How to fix" icon={Wrench}>
          <p className="max-w-[69ch] text-sm text-secondary">{def.fix}</p>
        </Panel>
      </div>
      {!crawl ? (
        <EmptyState title="No finished crawl yet" description="After a crawl, the URLs that fail this check are listed here." action={<ButtonLink href="/audit/crawls">Start a crawl</ButtonLink>} />
      ) : rows.length === 0 ? (
        <EmptyState title="No URLs have this issue" description="This check passed in the selected crawl." action={<ButtonLink href={`/audit/issues${qs({ crawl: crawlParam })}`} variant="secondary">All issues</ButtonLink>} />
      ) : (
        <Section
          title="Affected URLs"
          description={
            tracked
              ? "Fixes lists each of these with what to change, then checks the live page and measures what the change did."
              : "This check has no entry in Fixes. Change the pages, and the next crawl stops finding them."
          }
          className="mt-0"
        >
          <DataTable
            filename={`audit-${code}`}
            columns={filledColumns(
              [
                { key: "url", label: "URL", format: "url" as const },
                { key: "title", label: "Page title" },
                ...(def.detailLabel ? [{ key: "detail", label: def.detailLabel }] : []),
                { key: "statusCode", label: "Status", format: "number" as const, width: 70 },
                { key: "isNewLabel", label: "Change", format: "badge" as const, width: 80 },
                ...(inspect ? [{ key: "inspect", label: "In Google", format: "link" as const, href: "/indexing/inspect?url={url}", sortable: false, help: "Opens URL inspection with this address filled in, to ask Google whether it has the page indexed. Nothing is asked until you run it there." }] : []),
              ],
              tableRows,
            )}
            rows={tableRows}
            initialSort={newCount > 0 ? { key: "isNewLabel", desc: true } : undefined}
          />
        </Section>
      )}
    </>
  );
}
