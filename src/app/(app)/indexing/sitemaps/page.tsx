import { ApiError } from "@/components/api-error";
import { DataTable } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { formatDateTime } from "@/lib/format";
import { currentTimeZone } from "@/lib/workspace/current";
import { googleApis } from "@/modules/google/apis";
import { gscSource, sitemapFigures, sitemapsSentence } from "@/modules/google/brief";
import type { GscSitemap } from "@/modules/google/types";
import { GscBriefing, gscPropertyContext } from "@/modules/google/ui/context";
import { IndexingTabs } from "@/modules/indexing/ui/tabs";

export const metadata = { title: "Sitemaps · Indexing" };

const PAGE = { title: "Sitemaps", description: "The sitemaps submitted in Search Console, and whether Google could read them." };

export default async function SitemapsPage({ searchParams }: PageProps<"/indexing/sitemaps">) {
  const sp = await searchParams;
  const ctx = await gscPropertyContext(sp, PAGE, <IndexingTabs />);
  if (!ctx.ready) return ctx.view;
  const { project } = ctx;

  const timeZone = await currentTimeZone();
  let maps: GscSitemap[] = [];
  let error: unknown = null;
  try {
    maps = await (await googleApis(project.workspaceId)).gsc.sitemaps(project.gscProperty);
  } catch (e) {
    error = e;
  }

  const submitHref = `https://search.google.com/search-console/sitemaps?resource_id=${encodeURIComponent(project.gscProperty)}`;

  return (
    <>
      <PageHeader {...PAGE} />
      <IndexingTabs />
      <StatusLine items={[gscSource(project.gscProperty), "Read live from Google each time this page opens"]} />
      {error ? (
        <div className="mb-4">
          <ApiError error={error} />
        </div>
      ) : (
        <GscBriefing sentence={sitemapsSentence(maps)} figures={sitemapFigures(maps)} />
      )}
      {/* A failed read says nothing about how many there are, so no count and no empty table. */}
      {!error && maps.length === 0 && (
        <div className="mt-6">
          <EmptyState
            title="No sitemap is submitted in Search Console"
            description="A submitted sitemap tells Google which pages you want indexed, and this page then shows whether Google could read it. SEOpen reads Search Console without write access, so it is submitted there."
            action={
              <a target="_blank" rel="noreferrer" className="text-sm font-medium text-accent underline-offset-3 hover:underline" href={submitHref}>
                Submit a sitemap in Search Console
              </a>
            }
          />
        </div>
      )}
      {!error && maps.length > 0 && (
        <Section title={`Submitted sitemaps (${maps.length})`} className="mt-6">
          <DataTable
            searchable={maps.length > 10}
            filename={`${project.domain}-sitemaps`}
            columns={[
              { key: "path", label: "Sitemap", format: "url" },
              { key: "kind", label: "Type", format: "badge" },
              { key: "submitted", label: "URLs", format: "number" },
              { key: "errors", label: "Errors", format: "number" },
              { key: "warnings", label: "Warnings", format: "number" },
              { key: "read", label: "Last read", data: true },
              { key: "sent", label: "Submitted", data: true },
              { key: "pending", label: "Status", format: "badge" },
            ]}
            rows={maps.map((m) => ({
              ...m,
              kind: m.isSitemapsIndex ? "Index" : m.type ? m.type.charAt(0).toUpperCase() + m.type.slice(1).toLowerCase() : "Sitemap",
              read: m.lastDownloaded ? formatDateTime(m.lastDownloaded, timeZone) : "Never",
              sent: m.lastSubmitted ? formatDateTime(m.lastSubmitted, timeZone) : "–",
              pending: m.isPending ? "Pending" : m.errors ? "Errors" : "OK",
            }))}
          />
        </Section>
      )}
      {(!!error || maps.length > 0) && (
        <p className="mt-4 text-sm text-muted">
          To add a sitemap, submit it in{" "}
          <a target="_blank" rel="noreferrer" className="text-accent underline-offset-3 hover:underline" href={submitHref}>
            Search Console
          </a>
          . SEOpen reads Search Console without write access.
        </p>
      )}
    </>
  );
}
