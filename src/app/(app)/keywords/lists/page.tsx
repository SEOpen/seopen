import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { DataTable, type ColumnSpec } from "@/components/ui/data-table";
import { EmptyState } from "@/components/ui/empty-state";
import { FigureView } from "@/components/ui/figure";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { StatusLine } from "@/components/ui/status-line";
import { ModuleTabs } from "@/components/ui/tabs";
import { getCurrentProject } from "@/lib/projects";
import { projectScope, type ProjectScope } from "@/lib/workspace";
import { currentTimeZone } from "@/lib/workspace/current";
import { ActionForm } from "@/components/ui/action-form";
import { createList } from "@/modules/keywords/actions";
import { listsFigures, listsSentence } from "@/modules/keywords/brief";
import { listSummaries } from "@/modules/keywords/lists";
import { href, keywordTabs, param, resolveMarket } from "@/modules/keywords/market";
import { columnsWithData } from "@/modules/keywords/transform";
import { rules } from "@/plan-policy/rules";

export const metadata = { title: "Saved keyword lists" };

const COLUMNS: ColumnSpec[] = [
  { key: "name", label: "List", format: "link", href: "/keywords/lists/{id}" },
  { key: "keywords", label: "Keywords", format: "number" },
  { key: "volume", label: "Searches a month", format: "number" },
  { key: "avgKd", label: "Average difficulty", format: "bar", help: "The average keyword difficulty of the list's keywords that have a score, from 0 to 100. Lower is easier." },
  { key: "updatedAt", label: "Updated", format: "date" },
];

export default async function ListsPage({ searchParams }: PageProps<"/keywords/lists">) {
  const sp = await searchParams;
  const project = await getCurrentProject();
  const m = resolveMarket(param(sp.loc), project);
  const q = (param(sp.q) ?? "").trim().toLowerCase();

  return (
    <>
      <PageHeader title="Saved keyword lists" description="Keywords you picked while researching, kept in lists so you can come back to them, export them or track them." />
      <ModuleTabs tabs={keywordTabs(q, m.locationCode)} />
      {project && <StatusLine items={[project.name, "Numbers are from when each keyword was saved", `Saving and viewing ${rules.hasPlans ? "use no credits" : "cost nothing"}`]} />}
      {!project ? <NoProject /> : <Lists scope={projectScope(project)} ideasHref={href("/keywords/ideas", { loc: m.locationCode })} />}
    </>
  );
}

async function Lists({ scope, ideasHref }: { scope: ProjectScope; ideasHref: string }) {
  const [lists, timeZone] = await Promise.all([listSummaries(scope), currentTimeZone()]);
  return (
    <>
      {lists.length > 0 && (
        <Briefing sentence={listsSentence(lists, new Date())}>
          {listsFigures(lists, timeZone).map((f) => (
            <FigureView key={f.id} data={f} />
          ))}
        </Briefing>
      )}
      <div className="module-rail mt-6">
        {lists.length ? (
          <Section title="Your lists" className="mt-0">
            <DataTable filename="keyword-lists" columns={columnsWithData(COLUMNS, lists)} rows={lists} />
          </Section>
        ) : (
          <EmptyState
            title="No lists yet"
            description="A list holds keywords with the volume, difficulty and intent they had when you saved them. Select keywords in Keyword ideas, a domain's keywords or Keyword gap and choose “Add to list”, or create an empty list here."
            action={
              <ButtonLink href={ideasHref} variant="secondary">
                Find keyword ideas
              </ButtonLink>
            }
          />
        )}
        <Card className="self-start">
          <CardHeader title="New list" />
          <CardBody>
            <ActionForm action={createList} className="flex gap-2">
              <Input name="name" placeholder="e.g. Blog topics" required maxLength={80} aria-label="List name" />
              <Button type="submit">Create</Button>
            </ActionForm>
          </CardBody>
        </Card>
      </div>
    </>
  );
}
