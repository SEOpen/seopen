import Link from "next/link";
import { addCompetitorsFromForm, removeCompetitor } from "@/app/actions/projects";
import { CompetitorForm } from "@/components/competitor-form";
import { NoProject } from "@/components/require-project";
import { Briefing } from "@/components/ui/briefing";
import { Button, ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Figure } from "@/components/ui/figure";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { formatNumber } from "@/lib/format";
import { getCurrentProject, listCompetitors } from "@/lib/projects";
import { projectScope } from "@/lib/workspace";
import { competitorLinks, competitorsSentence } from "@/modules/domains/competitor-links";
import { CompetitorTabs } from "@/modules/domains/components/competitor-tabs";
import { listTeardowns } from "@/modules/domains/teardowns";

export const metadata = { title: "Competitors" };

const link = "text-accent underline-offset-3 hover:underline";

/** Where the list is read, so one page says what adding a competitor changes. */
const USED_BY = [
  { href: "/rank/competitors", label: "Rankings", what: "share of voice and position on your tracked keywords" },
  { href: "/ai/brands", label: "AI visibility", what: "which brands the assistants name beside you" },
  { href: "/domains/gap", label: "Keyword gap", what: "keywords they rank for and you don't" },
  { href: "/backlinks/gap", label: "Link gap", what: "sites that link to them and not to you" },
  { href: "/content/briefs", label: "Content briefs", what: "whose pages a brief compares yours with" },
];

/**
 * The project's competitor list in one place: add, remove, and where each one can be looked at. The
 * list itself is the same one Project settings edits.
 */
export default async function CompetitorsPage() {
  const project = await getCurrentProject();
  const header = (
    <>
      <PageHeader title="Competitors" description="The sites you measure yourself against: one list, used everywhere SEOpen compares you with someone." />
      <CompetitorTabs />
    </>
  );
  if (!project) {
    return (
      <>
        {header}
        <NoProject />
      </>
    );
  }
  const scope = projectScope(project);
  const [domains, teardowns] = await Promise.all([listCompetitors(scope), listTeardowns(scope)]);
  // The newest teardown of each domain: the list is newest first.
  const teardownOf = new Map<string, number>();
  for (const t of teardowns) if (!teardownOf.has(t.domain)) teardownOf.set(t.domain, t.id);
  const withTeardown = domains.filter((d) => teardownOf.has(d)).length;

  return (
    <>
      {header}
      <Briefing sentence={competitorsSentence(domains.length, withTeardown)}>
        <Figure label="Competitors" value={formatNumber(domains.length)} caption="On this project's list" />
        <Figure label="Teardowns" value={formatNumber(teardowns.length)} caption="Saved by your AI agent" href="/competitors/teardowns" help="A teardown is a write-up of how one site wins its search traffic and the moves worth copying. Your AI agent writes it and saves it here." />
      </Briefing>

      <div className="module-rail mt-6">
        <Section title="Your competitors" description="Each link opens that tool with this competitor filled in. Nothing is looked up until you press its button there.">
          {domains.length ? (
            <ul className="panel divide-y divide-line-soft text-sm">
              {domains.map((d) => {
                const to = competitorLinks(project.domain, d);
                const teardown = teardownOf.get(d);
                return (
                  <li key={d} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2.5">
                    <span className="min-w-0 flex-1 basis-48 font-medium [overflow-wrap:anywhere]">{d}</span>
                    <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      <Link href={to.research} className={link}>
                        Research
                      </Link>
                      <Link href={to.keywordGap} className={link}>
                        Keyword gap
                      </Link>
                      <Link href={to.linkGap} className={link}>
                        Link gap
                      </Link>
                      {teardown != null && (
                        <Link href={`/competitors/teardowns/${teardown}`} className={link}>
                          Teardown
                        </Link>
                      )}
                    </span>
                    <form action={removeCompetitor.bind(null, project.id, d)} className="shrink-0">
                      <Button variant="ghost" size="sm" type="submit" aria-label={`Remove ${d}`}>
                        Remove
                      </Button>
                    </form>
                  </li>
                );
              })}
            </ul>
          ) : (
            <EmptyState
              level={3}
              title="No competitors yet"
              description="Add a site on the right, or let SEOpen find the sites that rank for the same keywords as you."
              action={
                <ButtonLink href="/domains/competitors" variant="secondary">
                  Find similar sites
                </ButtonLink>
              }
            />
          )}
        </Section>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title="Add a competitor" description="One or more websites, separated by spaces or commas." />
            <CardBody>
              <CompetitorForm action={addCompetitorsFromForm.bind(null, project.id)} />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Where this list is used" />
            <CardBody>
              <ul className="flex flex-col gap-2 text-sm">
                {USED_BY.map((u) => (
                  <li key={u.href}>
                    <Link href={u.href} className={link}>
                      {u.label}
                    </Link>
                    <span className="text-secondary">: {u.what}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Find more" />
            <CardBody>
              <ul className="flex flex-col gap-2 text-sm">
                <li>
                  <Link href="/domains/competitors" className={link}>
                    Similar sites
                  </Link>
                  <span className="text-secondary">: sites that rank for the same keywords as {project.domain}</span>
                </li>
                <li>
                  <Link href="/rank/competitors" className={link}>
                    Other sites in your results
                  </Link>
                  <span className="text-secondary">: who else shows up for your tracked keywords</span>
                </li>
                <li>
                  <Link href="/ai/brands" className={link}>
                    Suggested from AI answers
                  </Link>
                  <span className="text-secondary">: sites the assistants cite often</span>
                </li>
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </>
  );
}
