// 020: what differs between the agents.
import { existsSync } from "node:fs";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { CHAT_AGENTS } from "@finapp/shared/chat";
import { describe, expect, it } from "vitest";
import { AGENT_PROFILES, geminiToolName, isGeminiSignInError } from "./agent-profiles.ts";

const gemini = AGENT_PROFILES.gemini;

describe("AGENT_PROFILES", () => {
  it("has one profile per listed agent, each with an installed program", () => {
    expect(Object.keys(AGENT_PROFILES).sort()).toEqual(CHAT_AGENTS.map((a) => a.id).sort());
    for (const { id } of CHAT_AGENTS) expect(existsSync(AGENT_PROFILES[id].bin()), id).toBe(true);
  });
});

describe("Gemini's private files", () => {
  const files = () => new Map(gemini.files!("INSTRUCTIONS").map((f) => [f.path, f.content]));

  it("are the settings, the instructions, the policy and an empty .env that ends the search upwards", () => {
    expect([...files().keys()].sort()).toEqual(["home/.gemini/AGENTS.md", "home/.gemini/settings.json", "home/policy.toml", "work/.gemini/.env"]);
    expect(files().get("work/.gemini/.env")).toBe("");
    expect(files().get("home/.gemini/AGENTS.md")).toBe("INSTRUCTIONS");
    expect(gemini.args("/private")).toEqual(["--acp", "--policy", "/private/home/policy.toml"]);
  });

  it("turn off saved history, updates, statistics, telemetry, hooks, skills, subagents and parent lookups", () => {
    expect(JSON.parse(files().get("home/.gemini/settings.json")!)).toMatchObject({
      general: { enableAutoUpdate: false, sessionRetention: { enabled: false } },
      privacy: { usageStatisticsEnabled: false },
      telemetry: { enabled: false },
      context: { fileName: "AGENTS.md", memoryBoundaryMarkers: [] },
      mcp: { allowed: ["personalfinapp"] },
      tools: { truncateToolOutputThreshold: 0 },
      skills: { enabled: false },
      hooksConfig: { enabled: false },
      experimental: { enableAgents: false },
      advanced: { ignoreLocalEnv: true },
    });
  });

  it("deny every tool but the app's, each named in full", () => {
    const allowed = JSON.stringify(AGENT_TOOL_NAMES.map((n) => `mcp_personalfinapp_${n}`));
    const lines = files().get("home/policy.toml")!.split("\n").map((l) => l.trim()).filter(Boolean);
    expect(lines.slice(0, 5)).toEqual(["[[rule]]", 'toolName = "*"', 'decision = "deny"', "priority = 1", "[[rule]]"]);
    expect(lines[5]!.replaceAll(" ", "")).toBe(`toolName=${allowed}`);
    expect(lines.slice(6)).toEqual(['decision = "allow"', "priority = 950"]);
  });
});

describe("geminiToolName", () => {
  it("is the part of the call id before the first __", () => {
    expect(geminiToolName({ toolCallId: "read_file__read_file_1_0" })).toBe("read_file");
    expect(geminiToolName({ toolCallId: "a__b__c" })).toBe("a");
    expect(gemini.toolName({ toolCallId: "x__1" })).toBe("x");
  });

  it.each(["", "read_file", "__1", "a_b"])("is nothing for %j", (toolCallId) => {
    expect(geminiToolName({ toolCallId, _meta: { claudeCode: { toolName: "Bash" } } })).toBeUndefined();
  });

  it("never throws for a call id that is not text", () => {
    for (const toolCallId of [undefined, null, 4, {}]) expect(geminiToolName({ toolCallId: toolCallId as never })).toBeUndefined();
  });
});

describe("isGeminiSignInError", () => {
  it.each([
    { code: -32000 }, { code: 401 }, { code: 403, message: "denied" },
    { code: 400, message: '{"error":{"message":"API key not valid. Please pass a valid API key."}}' },
    { code: 400, message: "reason: API_KEY_INVALID" },
  ])("is true for %j", (error) => {
    expect(isGeminiSignInError(error)).toBe(true);
    expect(gemini.isSignInError(error)).toBe(true);
  });

  it.each([
    undefined, null, 401, "401", {}, { code: "401" }, { code: 400 }, { code: 400, message: "bad request" },
    { code: 400, message: 4 }, { code: 429, message: "API key not valid" }, { code: 500 }, new Error("API key not valid"),
  ])("is false for %j", (error) => {
    expect(isGeminiSignInError(error)).toBe(false);
  });
});
