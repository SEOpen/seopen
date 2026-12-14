import { ButtonLink } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ApiKeyTable } from "@/components/settings/api-key-table";
import { ConnectedAppTable } from "@/components/settings/connected-app-table";
import { NewApiKey } from "@/components/settings/new-api-key";
import { isFree } from "@/lib/billing/gates";
import { appOrigin } from "@/lib/hosts";
import { canResearch, canWrite, listApiKeys } from "@/lib/mcp/keys";
import { listConnectedApps } from "@/lib/mcp/oauth";
import { cn } from "@/lib/utils";
import { rules } from "@/plan-policy/rules";
import { currentWorkspace } from "@/lib/workspace/current";
import { ConnectAppNote } from "@/public-signup/agents";

export const metadata = { title: "Agents" };

/** What a key that may spend on research lookups may do, after "Read and". */
const RESEARCHES = rules.hasPlans ? "spend credits" : "run research lookups";

/** What the Make a key card says a research key can do. */
const RESEARCH_KEY = rules.hasPlans
  ? ` A key that can spend ${rules.researchNoun} can run keyword, domain and backlink lookups, each up to the limit its call names.`
  : " A key that can run research lookups can look up keywords, domains and backlinks, each up to the limit its call names.";

/** What a key or connected app may do beyond reading. */
function accessLabel(grant: { scopes: string[] }) {
  const write = canWrite(grant);
  const research = canResearch(grant);
  if (write && research) return `Read, make changes and ${RESEARCHES}`;
  if (write) return "Read and make changes";
  return research ? `Read and ${RESEARCHES}` : "Read only";
}

/** A connected app's name: what it calls itself, else its address. */
function appName(app: { name: string | null; uri: string | null; clientId: string }) {
  return app.name?.trim() || app.uri || app.clientId;
}

/**
 * The workspace's AI agent access to SEOpen's MCP server: API keys, and apps connected over OAuth
 * (src/lib/mcp/oauth.ts). Usage and limits are on Billing; the owner's spend, caps, ledger and jobs
 * are on /admin/spend.
 */
export default async function AgentsPage() {
  const ws = await currentWorkspace();
  const [keys, apps] = await Promise.all([listApiKeys({ workspaceId: ws.id }), listConnectedApps({ workspaceId: ws.id })]);
  const activeKeys = keys.filter((k) => !k.revokedAt);
  const free = isFree(ws);
  const endpoint = `${appOrigin()}/api/mcp`;
  const connected = activeKeys.length > 0 || apps.length > 0;

  return (
    <>
      <PageHeader
        title="Agents"
        description="Connect an AI agent such as Claude, ChatGPT, Claude Code or Cursor, so it can read this workspace's SEO data and, if you allow it, start checks and save teardowns and content briefs here."
      />
      {!connected && (
        <EmptyState
          title="No agent is connected yet"
          description="Connect an app such as Claude or ChatGPT with the address below, or make a key for a coding agent. Competitor teardowns are written by an agent, so they need one."
          action={
            <ButtonLink href="#connect" variant="secondary" size="sm">
              Connect an app
            </ButtonLink>
          }
        />
      )}
      {apps.length > 0 && (
        <Section title="Connected apps" className="mt-0">
          <ConnectedAppTable
            rows={apps.map((a) => ({
              id: a.id,
              name: appName(a),
              person: a.email ?? "A former member",
              access: accessLabel({ scopes: a.scopes ?? [] }),
              createdAt: a.createdAt ?? new Date(0),
              lastUsedAt: a.lastUsedAt,
            }))}
          />
        </Section>
      )}
      {activeKeys.length > 0 && (
        <Section title="API keys" className={cn(apps.length > 0 ? "mt-6" : "mt-0")}>
          <ApiKeyTable
            rows={activeKeys.map((k) => ({
              id: k.id,
              name: k.name,
              prefix: k.prefix,
              access: accessLabel(k),
              createdAt: k.createdAt,
              lastUsedAt: k.lastUsedAt,
            }))}
          />
        </Section>
      )}
      {/* The two ways in, side by side where there's room: an app that signs in, or a key for a coding agent. */}
      <div className="mt-6 grid items-start gap-4 @4xl/main:grid-cols-2">
      <Card id="connect" className="scroll-mt-20">
        <CardHeader
          title="Connect an app"
          description="Add SEOpen as a custom connector in Claude, a custom MCP server in ChatGPT, or in any app that supports remote MCP servers, using this address. The app sends you here to sign in and choose what it may do, with the same choices a key has."
        />
        <CardBody>
          <code className="block rounded-sm bg-surface-2 px-2 py-1 font-mono text-xs break-all">{endpoint}</code>
          <ConnectAppNote />
        </CardBody>
      </Card>
      <Card>
        <CardHeader
          title="Make a key"
          description={`A key can read every project and costs nothing. A key that can make changes can also set projects up and start checks, which count against ${rules.hasPlans ? "your plan" : "the workspace's monthly DataForSEO cap"}.${free ? "" : RESEARCH_KEY}`}
        />
        <CardBody>
          <NewApiKey endpoint={endpoint} free={free} />
        </CardBody>
      </Card>
      </div>
    </>
  );
}
