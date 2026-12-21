import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { connectingApp, consentAnswer } = await import("./connecting-app");

describe("connectingApp", () => {
  it("knows an app by the site its answer goes to, whatever it calls itself", () => {
    expect(connectingApp("https://chatgpt.com/connector/oauth/abc", "SEOpen")).toBe("chatgpt");
    expect(connectingApp("https://platform.openai.com/apps/callback", null)).toBe("chatgpt");
    expect(connectingApp("https://claude.ai/api/mcp/auth_callback", "Codex")).toBe("claude");
    expect(connectingApp("https://vscode.dev/redirect", null)).toBe("vscode");
  });

  it("knows an app by its own scheme", () => {
    expect(connectingApp("cursor://anysphere.cursor-mcp/oauth/callback", null)).toBe("cursor");
    expect(connectingApp("vscode-insiders://vscode.mcp/callback", null)).toBe("vscode");
  });

  it("takes the name's word only for an app on the machine itself", () => {
    expect(connectingApp("http://127.0.0.1:33418/callback", "Claude Code (seopen)")).toBe("claude_code");
    expect(connectingApp("http://localhost:1455/auth/callback", "Codex")).toBe("codex");
    expect(connectingApp("http://localhost:9/cb", "Gemini CLI MCP Client")).toBe("gemini_cli");
    expect(connectingApp("http://localhost:9/cb", "Acme's private agent")).toBe("other_local");
    expect(connectingApp("acme://callback", null)).toBe("other_local");
  });

  it("never passes on an app nobody listed", () => {
    expect(connectingApp("https://acme.example/callback", "ChatGPT")).toBe("other");
    expect(connectingApp("https://notchatgpt.com/callback", "ChatGPT")).toBe("other");
    expect(connectingApp("https://chatgpt.com.acme.example/callback", null)).toBe("other");
    expect(connectingApp("not a url", "Codex")).toBe("other");
  });
});

describe("consentAnswer", () => {
  it("reads what the provider did, not only what was pressed", () => {
    expect(consentAnswer(true, { redirect: true, url: "https://app.example/cb?code=x" })).toBe("allowed");
    expect(consentAnswer(true, { redirect: true, url: "https://app.example/cb?error=server_error" })).toBe("failed");
    expect(consentAnswer(false, { redirect: true, url: "https://app.example/cb?error=access_denied" })).toBe("declined");
    expect(consentAnswer(true, new Error("refused"))).toBe("failed");
  });
});
