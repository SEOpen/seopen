import type { McpServer } from "@modelcontextprotocol/server";
import { instrument, PostHog, type BeforeSendFn } from "@posthog/mcp";
import { posthogHost, posthogKey } from "@/lib/analytics/config";
import { canResearch, canWrite, type Principal } from "./keys";

/**
 * PostHog MCP Analytics on the MCP server: one `$mcp_tool_call` per tool call (tool, arguments,
 * duration, error), `$mcp_initialize` per connection and `$exception` for failed calls, in the app's
 * PostHog project. Off without NEXT_PUBLIC_POSTHOG_KEY, and never while tests run (posthogKey).
 *
 * - **Never a tool's result.** Results carry Search Console and GA4 data, which Google's Limited
 *   Use rules keep out of third-party analytics, and customers' own data besides. `beforeSend`
 *   drops `$mcp_response` from every event, so only the arguments the agent sent are recorded.
 * - **No tool listings.** Agents list the tools on almost every request, so `$mcp_tools_list` was
 *   about a third of the project's events and told nothing `$mcp_initialize` doesn't. `beforeSend` drops it.
 * - **Intent.** Every tool gets a `context` argument the agent fills in with what the user asked;
 *   the SDK takes it off before the tool runs and records it as `$mcp_intent`. No other argument is
 *   added: no model, no conversation id, no `get_more_tools`.
 * - **Who.** The distinct id is the user id, as in the app's events, with `workspace_id` and the
 *   key's rights on every event. A session is one key or app connection within one UTC hour,
 *   since the server is stateless and keeps no session of its own.
 */

export const INTENT_DESCRIPTION =
  "One short sentence: what the user asked you to do with this call, so SEOpen can see which jobs agents use it for. Leave out email addresses, passwords and keys.";

let client: PostHog | null | undefined;

function posthog(): PostHog | null {
  if (client === undefined) {
    const key = posthogKey();
    // A client of its own, as PostHog advises: these events carry `$lib: posthog-node-mcp`.
    client = key ? new PostHog(key, { host: posthogHost(), flushAt: 1, flushInterval: 0 }) : null;
  }
  return client;
}

/** Drops tool listings, and every tool result, before an event leaves; everything else passes. */
export const withoutResults: BeforeSendFn = (event) => {
  if (event.event === "$mcp_tools_list") return null;
  delete event.properties.$mcp_response;
  return event;
};

/** One session per key or app connection per UTC hour. The SDK hashes it into a `ses_` id. */
export function sessionKey(principal: Principal, now = new Date()): string {
  const via = principal.via.kind === "key" ? `key-${principal.via.keyId}` : `app-${principal.via.connectionId}`;
  return `${via}-${now.toISOString().slice(0, 13)}`;
}

/** Properties on every MCP event: the workspace, how the call came in, and what the key may do. */
export function principalProperties(principal: Principal): Record<string, string | number | boolean> {
  return {
    workspace_id: principal.workspaceId,
    via: principal.via.kind,
    ...(principal.via.kind === "app" && principal.via.name && { app_name: principal.via.name }),
    write: canWrite(principal),
    research: canResearch(principal),
  };
}

/** Instruments a freshly built server for one request. Does nothing when analytics is off. */
export function instrumentServer(server: McpServer, principal: Principal, ph: PostHog | null = posthog()): void {
  if (!ph) return;
  instrument(server, ph, {
    context: { description: INTENT_DESCRIPTION },
    captureModel: false,
    enableConversationId: false,
    reportMissing: false,
    identify: { distinctId: principal.userId },
    sessionId: () => sessionKey(principal),
    eventProperties: () => principalProperties(principal),
    beforeSend: withoutResults,
  });
}
