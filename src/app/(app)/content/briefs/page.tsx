import { NoProject } from "@/components/require-project";
import { ButtonLink } from "@/components/ui/button";
import { DataTable, type ColumnSpec } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { getCurrentProject } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { listBriefs } from "@/modules/content-briefs/ops";
import { toFill } from "@/modules/content-briefs/templates";
import { PAGE_TYPE_LABEL } from "@/modules/content-briefs/types";
import { rules } from "@/plan-policy/rules";

export const metadata = { title: "Content briefs" };

const COLUMNS: ColumnSpec[] = [
  { key: "keyword", label: "Keyword", format: "link", href: "/content/briefs/{id}" },
  { key: "type", label: "Page type" },
  { key: "toFill", label: "To fill", format: "number", help: "What only you can add and haven't yet: the angle the top 3 miss, your own numbers, tests, screenshots, prices and drawbacks." },
  { key: "volume", label: "Searches a month", format: "number" },
  // Without plans a credit is a cent, so the column is the dollars spent.
  rules.hasPlans ? { key: "credits", label: "Credits spent", format: "number" } : { key: "credits", label: "Spent", format: "usd" },
  { key: "createdAt", label: "Created", format: "date" },
];

export default async function BriefsPage() {
  const project = await getCurrentProject();
  const header = (
    <PageHeader
      title="Content briefs"
      description={project ? `What a page for one keyword should cover on ${project.name}, with the source and date of every figure: a brief, never the article itself.` : "What a page for one keyword should cover, with the source and date of every figure."}
      actions={project ? <ButtonLink href="/content/briefs/new">New content brief</ButtonLink> : undefined}
    />
  );
  if (!project) {
    return (
      <>
        {header}
        <NoProject />
      </>
    );
  }
  const briefs = await listBriefs(projectScope(project));
  const rows = briefs.map((b) => ({
    id: b.id,
    keyword: b.keyword,
    type: PAGE_TYPE_LABEL[b.pageType] ?? b.pageType,
    toFill: toFill(b.brief, b.fill).length,
    volume: b.brief.target.volume,
    credits: rules.hasPlans ? b.creditsSpent : b.creditsSpent * rules.creditUsd,
    createdAt: b.createdAt.toISOString(),
  }));

  return (
    <>
      {header}
      {rows.length ? (
        <DataTable filename="content-briefs" initialSort={{ key: "createdAt", desc: true }} columns={COLUMNS} rows={rows} />
      ) : (
        <EmptyState
          title="No content briefs yet"
          description={`Start one from a keyword: its top 10, questions, what the top 3 cover, a headings-only outline and internal links. Saved lookups are free; anything else shows its price${rules.hasPlans ? ` in ${rules.researchNoun}` : ""} first.`}
          action={<ButtonLink href="/content/briefs/new">New content brief</ButtonLink>}
        />
      )}
    </>
  );
}
