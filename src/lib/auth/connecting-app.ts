import { eq } from "drizzle-orm";
import { db } from "@/db";
import { oauthClients } from "@/db/schema";
import { analyticsEnabled, track } from "@/lib/analytics/server";
import { workspaceOfUser } from "./oauth";
import { localRedirect } from "./oauth-grants";

/**
 * Which app is asking to connect over OAuth, as an id from a fixed list, for analytics
 * (docs/conventions.md, "Analytics"). An app chooses its own name and anyone can register one, so
 * neither the name nor its address ever leaves here: an app nobody listed is `other`, or
 * `other_local` when it runs on the person's own machine.
 *
 * Where the browser goes back to decides, because only that app can receive the answer there. An app
 * on the machine itself has no address of its own, so its name decides, and that one is only its word.
 * An assistant's plugins all return to its own site: one installed from Codex may count as `chatgpt`.
 */
export const CONNECTING_APPS = ["chatgpt", "claude", "claude_code", "codex", "cursor", "vscode", "gemini_cli", "other", "other_local"] as const;
export type ConnectingApp = (typeof CONNECTING_APPS)[number];

const HOSTS: readonly (readonly [string, ConnectingApp])[] = [
  ["chatgpt.com", "chatgpt"],
  ["openai.com", "chatgpt"],
  ["claude.ai", "claude"],
  ["claude.com", "claude"],
  ["cursor.com", "cursor"],
  ["vscode.dev", "vscode"],
];

const SCHEMES: Readonly<Record<string, ConnectingApp>> = { "cursor:": "cursor", "vscode:": "vscode", "vscode-insiders:": "vscode" };

const NAMES: readonly (readonly [RegExp, ConnectingApp])[] = [
  [/\bclaude\b/i, "claude_code"],
  [/\bcodex\b/i, "codex"],
  [/\bcursor\b/i, "cursor"],
  [/\b(visual studio code|vs ?code)\b/i, "vscode"],
  [/\bgemini\b/i, "gemini_cli"],
];

/** The app behind a request, from the address its answer goes to and the name it registered. */
export function connectingApp(redirectUri: string, name: string | null | undefined): ConnectingApp {
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return "other";
  }
  if (Object.hasOwn(SCHEMES, url.protocol)) return SCHEMES[url.protocol];
  if (localRedirect(redirectUri)) return NAMES.find(([re]) => re.test(name ?? ""))?.[1] ?? "other_local";
  if (url.protocol !== "https:") return "other";
  return HOSTS.find(([host]) => url.hostname === host || url.hostname.endsWith(`.${host}`))?.[1] ?? "other";
}

/**
 * The app behind an OAuth request's query. The caller has checked the query's signature, or the
 * provider has. Null when it names no app this server knows.
 */
export async function connectingAppOf(query: string): Promise<ConnectingApp | null> {
  const params = new URLSearchParams(query);
  const clientId = params.get("client_id");
  const redirectUri = params.get("redirect_uri");
  if (!clientId || !redirectUri) return null;
  const [client] = await db.select({ name: oauthClients.name }).from(oauthClients).where(eq(oauthClients.clientId, clientId));
  return client ? connectingApp(redirectUri, client.name) : null;
}

/** What the person got from the consent page's Allow or Cancel. `failed`: they pressed one and the provider refused it. */
type Answer = "allowed" | "declined" | "failed";

/** Reads the answer from the consent endpoint's own reply: the address it sends the browser back to. */
export function consentAnswer(accept: boolean, returned: unknown): Answer {
  const url = returned && typeof returned === "object" && "url" in returned ? returned.url : null;
  if (typeof url !== "string" || !URL.canParse(url)) return "failed";
  if (!accept) return "declined";
  return new URL(url).searchParams.has("code") ? "allowed" : "failed";
}

/**
 * Sends `app_connect_answered` once the consent endpoint has replied. It runs inside the request that
 * connects the app, so nothing here may fail it.
 */
export async function trackConnectAnswer(userId: string, body: { accept?: unknown; scope?: unknown; oauth_query?: unknown } | undefined, returned: unknown): Promise<void> {
  if (!analyticsEnabled()) return;
  try {
    const answer = consentAnswer(body?.accept === true, returned);
    const app = typeof body?.oauth_query === "string" ? await connectingAppOf(body.oauth_query) : null;
    const scopes = answer === "allowed" && typeof body?.scope === "string" ? body.scope.split(" ") : [];
    track(
      userId,
      "app_connect_answered",
      { app, answer, write: scopes.includes("write"), research: scopes.includes("research") },
      { workspaceId: (await workspaceOfUser(userId)) ?? undefined },
    );
  } catch (err) {
    console.error("[analytics] app_connect_answered not sent:", err instanceof Error ? err.message : err);
  }
}
