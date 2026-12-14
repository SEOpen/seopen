import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { PostHog } from "@posthog/mcp";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { INTENT_DESCRIPTION, instrumentServer, principalProperties, sessionKey } from "./analytics";
import type { Principal } from "./keys";

const principal: Principal = {
  workspaceId: 7,
  userId: "user-1",
  scopes: ["read", "write"],
  expiresAt: null,
  via: { kind: "app", connectionId: 3, clientId: "c1", name: "Claude Code" },
};

/** A server with one tool, instrumented with a PostHog client whose capture is spied on, behind the SDK's stateless handler. */
function setup() {
  const posthog = new PostHog("phc_test", { host: "http://127.0.0.1:9", flushAt: 1, flushInterval: 0, disabled: true });
  const capture = vi.spyOn(posthog, "capture");
  const seen: unknown[] = [];
  const handler = createMcpHandler(
    () => {
      const server = new McpServer({ name: "seopen", version: "1.0.0" });
      instrumentServer(server, principal, posthog);
      server.registerTool("get_rankings", { description: "Rankings", inputSchema: z.object({ project: z.string() }) }, async (args) => {
        seen.push(args);
        return { content: [{ type: "text", text: JSON.stringify({ keyword: "secret keyword", position: 3 }) }] };
      });
      return server;
    },
    { legacy: "stateless", responseMode: "json" },
  );
  const fetch = async (input: string | URL | Request, init?: RequestInit) => handler.fetch(new Request(input, init));
  return { capture, seen, fetch };
}

async function connect(fetch: typeof globalThis.fetch) {
  const client = new Client({ name: "seopen-test", version: "1.0.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://127.0.0.1:4100/api/mcp"), { fetch }));
  return client;
}

const captured = (capture: ReturnType<typeof setup>["capture"]) =>
  capture.mock.calls.map(([e]) => e as unknown as { event: string; distinctId?: string; distinct_id?: string; properties: Record<string, unknown> });

describe("MCP analytics", () => {
  it("adds only the context argument, and the tool never sees it", async () => {
    const { seen, fetch } = setup();
    const client = await connect(fetch as typeof globalThis.fetch);
    const { tools } = await client.listTools();
    const schema = tools[0].inputSchema as { properties: Record<string, { description?: string }> };
    expect(Object.keys(schema.properties).sort()).toEqual(["context", "project"]);
    expect(schema.properties.context.description).toContain(INTENT_DESCRIPTION);
    await client.callTool({ name: "get_rankings", arguments: { project: "example.com", context: "Check how rankings moved this week" } });
    expect(seen).toEqual([{ project: "example.com" }]);
  });

  it("records the call with arguments and intent, never the result", async () => {
    const { capture, fetch } = setup();
    const client = await connect(fetch as typeof globalThis.fetch);
    await client.callTool({ name: "get_rankings", arguments: { project: "example.com", context: "Check how rankings moved this week" } });
    await vi.waitFor(() => expect(captured(capture).some((e) => e.event === "$mcp_tool_call")).toBe(true));
    const events = captured(capture);
    const call = events.find((e) => e.event === "$mcp_tool_call")!;
    expect(call.properties.$mcp_tool_name).toBe("get_rankings");
    expect(call.properties.$mcp_intent).toBe("Check how rankings moved this week");
    expect(JSON.stringify(call.properties.$mcp_parameters)).toContain("example.com");
    expect(call.properties.workspace_id).toBe(7);
    expect(call.properties.app_name).toBe("Claude Code");
    expect(call.distinctId ?? call.distinct_id).toBe("user-1");
    for (const e of events) {
      expect(e.properties).not.toHaveProperty("$mcp_response");
      expect(JSON.stringify(e)).not.toContain("secret keyword");
    }
  });

  it("doesn't record tool listings", async () => {
    const { capture, fetch } = setup();
    const client = await connect(fetch as typeof globalThis.fetch);
    await client.listTools();
    await client.callTool({ name: "get_rankings", arguments: { project: "example.com", context: "Check rankings" } });
    await vi.waitFor(() => expect(captured(capture).some((e) => e.event === "$mcp_tool_call")).toBe(true));
    expect(captured(capture).map((e) => e.event)).not.toContain("$mcp_tools_list");
  });

  it("does nothing without a PostHog client", () => {
    const server = new McpServer({ name: "seopen", version: "1.0.0" });
    const register = server.registerTool;
    instrumentServer(server, principal, null);
    expect(server.registerTool).toBe(register);
  });

  it("groups calls by connection and UTC hour, and describes the key", () => {
    const at = new Date("2026-12-03T17:45:00Z");
    expect(sessionKey(principal, at)).toBe("app-3-2026-12-03T17");
    expect(sessionKey({ ...principal, via: { kind: "key", keyId: 9 } }, at)).toBe("key-9-2026-12-03T17");
    expect(principalProperties({ ...principal, via: { kind: "key", keyId: 9 } })).not.toHaveProperty("app_name");
  });
});
