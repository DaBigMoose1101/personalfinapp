import { PassThrough, Readable, Writable } from "node:stream";
import { spawn, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import * as acp from "@agentclientprotocol/sdk";
import type { PermissionOption, SessionUpdate } from "@agentclientprotocol/sdk";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { describe, expect, it, vi } from "vitest";
import {
  agentEnv, connectClient, decidePermission, guardInput, KILL_AFTER_MS, killGroup, ourToolName, toChatError, toolNameFromMeta, withDeadline,
} from "./agent-process.ts";
import { ChatError, NOT_STARTED, SIGN_IN, SignInError } from "./chat.ts";

describe("agentEnv (AC7)", () => {
  it("copies only the allowed, non-empty names and adds the three fixed ones", () => {
    const source = {
      HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t",
      CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "http://x", CLAUDE_CODE_OAUTH_TOKEN: "o",
      PLAID_SECRET: "s", PLAID_CLIENT_ID: "i", FINAPP_DATA_DIR: "/d", FINAPP_PORT: "1", NODE_OPTIONS: "--require x",
      CLAUDE_CODE_EXECUTABLE: "/evil", SHELL: "/bin/sh", https_proxy: "p", ENABLE_TOOL_SEARCH: "true",
    };
    const copy = { ...source };
    expect(agentEnv(source)).toEqual({
      HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t",
      CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "http://x", CLAUDE_CODE_OAUTH_TOKEN: "o",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_TOOL_SEARCH: "false",
    });
    expect(source).toEqual(copy);
  });

  it("leaves out empty and unset values", () => {
    expect(agentEnv({ HOME: "", PATH: undefined, USER: "u" })).toEqual({
      USER: "u",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_TOOL_SEARCH: "false",
    });
  });
});

const NEAR_MISSES = [
  undefined, "", "Bash", "Read", "get_accounts", "mcp__personalfinapp__", "mcp__personalfinapp__get_accounts2",
  "mcp__personalfinapp2__get_accounts", "MCP__personalfinapp__get_accounts", "mcp__Personalfinapp__get_accounts",
  "mcp__personalfinapp__Get_Accounts", " mcp__personalfinapp__get_accounts", "mcp__personalfinapp__get_accounts\n",
  "mcp__personalfinapp__request_bank_sign_in", "mcp__other__get_accounts", "mcp__personalfinapp__constructor", "mcp__personalfinapp__toString",
];

const OPTIONS: PermissionOption[] = [
  { optionId: "aa", name: "Always", kind: "allow_always" },
  { optionId: "ao", name: "Yes", kind: "allow_once" },
  { optionId: "ao2", name: "Yes too", kind: "allow_once" },
  { optionId: "ra", name: "Never", kind: "reject_always" },
  { optionId: "ro", name: "No", kind: "reject_once" },
];
const selected = (optionId: string) => ({ outcome: "selected", optionId });

describe("ourToolName and decidePermission (AC8)", () => {
  it.each(AGENT_TOOL_NAMES)("allows %s once", (name) => {
    expect(ourToolName(`mcp__personalfinapp__${name}`)).toBe(name);
    expect(decidePermission(`mcp__personalfinapp__${name}`, OPTIONS)).toEqual(selected("ao"));
  });

  it.each(NEAR_MISSES)("rejects %j", (name) => {
    expect(ourToolName(name)).toBeUndefined();
    expect(decidePermission(name, OPTIONS)).toEqual(selected("ro"));
  });

  it("cancels when the wanted kind is missing, never choosing an _always option", () => {
    const always = OPTIONS.filter((o) => o.kind.endsWith("_always"));
    const cancelled = { outcome: "cancelled" };
    expect(decidePermission("mcp__personalfinapp__get_accounts", always)).toEqual(cancelled);
    expect(decidePermission("Bash", always)).toEqual(cancelled);
    expect(decidePermission("mcp__personalfinapp__get_accounts", [OPTIONS[4]!])).toEqual(cancelled);
    expect(decidePermission("Bash", [OPTIONS[1]!])).toEqual(cancelled);
    expect(decidePermission("Bash", [])).toEqual(cancelled);
  });
});

describe("toolNameFromMeta", () => {
  it("reads only a string at claudeCode.toolName", () => {
    expect(toolNameFromMeta({ claudeCode: { toolName: "Bash" } })).toBe("Bash");
    for (const meta of [undefined, null, "Bash", 1, [], {}, { claudeCode: null }, { claudeCode: "x" }, { claudeCode: {} }, { claudeCode: { toolName: 4 } }, { toolName: "Bash" }]) {
      expect(toolNameFromMeta(meta)).toBeUndefined();
    }
  });
});

describe("guardInput (AC4)", () => {
  it.each([
    ["plain words", "plain words"],
    ["@/etc/passwd", "@ /etc/passwd"],
    ["see @~/.env", "see @ ~/.env"],
    ["a\n@../x\t@y", "a\n@ ../x\t@ y"],
    ["看。@/p 看@q", "看。@ /p 看@ q"],
    ['@"/a b"', '@ "/a b"'],
    ["(@x) @@y", "(@ x) @ @ y"],
    ["mail a@b.com or x2@y", "mail a@b.com or x2@y"],
    ["a\u00a0@x\u3000@y", "a\u00a0@ x\u3000@ y"],
    ["/plugin install x", "Message: /plugin install x"],
    ["  /remote-control", "Message:   /remote-control"],
    ["\n\t/clear", "Message: \n\t/clear"],
    ["1/2 of it", "1/2 of it"],
    ["", ""],
  ])("turns %j into %j", (input, output) => {
    expect(guardInput(input)).toBe(output);
  });
});

describe("withDeadline", () => {
  it("passes through a result or a failure that comes in time", async () => {
    await expect(withDeadline(Promise.resolve(1), 1000)).resolves.toBe(1);
    await expect(withDeadline(Promise.reject(new Error("no")), 1000)).rejects.toThrow("no");
  });

  it("rejects after the deadline, and a later failure is handled", async () => {
    let fail!: (e: Error) => void;
    const slow = new Promise((_r, reject) => (fail = reject));
    await expect(withDeadline(slow, 10)).rejects.toThrow("timed out");
    fail(new Error("late"));
    await new Promise((done) => setTimeout(done, 10));
  });

  it("leaves no timer behind", async () => {
    vi.useFakeTimers();
    try {
      await withDeadline(Promise.resolve(1), 30_000);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("toChatError", () => {
  it("recognizes sign-in by the code and keeps none of the agent's details", () => {
    const signIn = toChatError(Object.assign(new Error("secret detail"), { code: -32000, data: "secret" }));
    expect(signIn).toBeInstanceOf(SignInError);
    expect(signIn.message).toBe(SIGN_IN);
    for (const cause of [new Error("secret detail"), { code: -32603 }, null, undefined, "secret", 3]) {
      const error = toChatError(cause);
      expect(error).toBeInstanceOf(ChatError);
      expect(error).not.toBeInstanceOf(SignInError);
      expect(error.message).toBe(NOT_STARTED);
      expect(error.status).toBe(409);
      expect(JSON.stringify(error) + String(error.cause)).not.toContain("secret");
    }
  });
});

/** A stand-in adapter on two pipes, driven by the real ACP library. */
function fakeAdapter() {
  const toAgent = new PassThrough();
  const fromAgent = new PassThrough();
  const texts: string[] = [];
  const tools: string[] = [];
  const connection = connectClient(
    { stdin: toAgent, stdout: fromAgent } as unknown as ChildProcess,
    { onText: (t) => texts.push(t), onTool: (n) => tools.push(n) },
  );
  const agent = acp
    .agent()
    .connect(acp.ndJsonStream(Writable.toWeb(fromAgent), Readable.toWeb(toAgent) as ReadableStream<Uint8Array>));
  const update = (value: object) =>
    agent.client.notify(acp.methods.client.session.update, { sessionId: "s", update: value as SessionUpdate });
  const ask = (toolCall: object) =>
    agent.client.request(acp.methods.client.session.requestPermission, {
      sessionId: "s", toolCall: toolCall as { toolCallId: string }, options: OPTIONS,
    });
  const close = () => { connection.close(); agent.close(); };
  return { agent, connection, texts, tools, update, ask, close };
}
const meta = (toolName: string) => ({ claudeCode: { toolName } });
const tick = () => new Promise((done) => setTimeout(done, 30));

describe("connectClient", () => {
  it("passes on agent text only", async () => {
    const fake = fakeAdapter();
    const content = { type: "text", text: "hello" };
    await fake.update({ sessionUpdate: "agent_thought_chunk", content: { type: "text", text: "thought" } });
    await fake.update({ sessionUpdate: "user_message_chunk", content: { type: "text", text: "user" } });
    await fake.update({ sessionUpdate: "agent_message_chunk", content });
    await tick();
    expect(fake.texts).toEqual(["hello"]);
    fake.close();
  });

  it("reports each of our tool calls once, and no other tool", async () => {
    const fake = fakeAdapter();
    const call = (id: string, name: string, kind = "tool_call") =>
      fake.update({ sessionUpdate: kind, toolCallId: id, title: "mcp__personalfinapp__save_chart", _meta: meta(name) });
    await call("1", "mcp__personalfinapp__get_accounts");
    await call("1", "mcp__personalfinapp__get_accounts", "tool_call_update");
    await call("2", "Read");
    await call("3", "mcp__other__read");
    await call("4", "mcp__personalfinapp__get_accounts");
    await fake.update({ sessionUpdate: "tool_call", toolCallId: "5", title: "mcp__personalfinapp__get_accounts" });
    await tick();
    expect(fake.tools).toEqual(["get_accounts", "get_accounts"]);
    fake.close();
  });

  it("decides from the request's metadata or the earlier tool_call, never the title", async () => {
    const fake = fakeAdapter();
    const ours = "mcp__personalfinapp__get_accounts";
    await fake.update({ sessionUpdate: "tool_call", toolCallId: "known", title: "x", _meta: meta(ours) });
    await fake.update({ sessionUpdate: "tool_call", toolCallId: "bash", title: ours, _meta: meta("Bash") });
    await tick();
    await expect(fake.ask({ toolCallId: "a", _meta: meta(ours) })).resolves.toEqual({ outcome: selected("ao") });
    await expect(fake.ask({ toolCallId: "known" })).resolves.toEqual({ outcome: selected("ao") });
    await expect(fake.ask({ toolCallId: "bash" })).resolves.toEqual({ outcome: selected("ro") });
    await expect(fake.ask({ toolCallId: "b", title: ours, name: ours })).resolves.toEqual({ outcome: selected("ro") });
    await expect(fake.ask({ toolCallId: "known", title: ours, _meta: meta("Bash") })).resolves.toEqual({ outcome: selected("ro") });
    fake.close();
  });

  it("has no file or terminal methods", async () => {
    const fake = fakeAdapter();
    const notFound = { code: -32601 };
    await expect(fake.agent.client.request(acp.methods.client.fs.readTextFile, { sessionId: "s", path: "/etc/passwd" })).rejects.toMatchObject(notFound);
    await expect(fake.agent.client.request(acp.methods.client.fs.writeTextFile, { sessionId: "s", path: "/tmp/x", content: "" })).rejects.toMatchObject(notFound);
    await expect(fake.agent.client.request(acp.methods.client.terminal.create, { sessionId: "s", command: "ls" })).rejects.toMatchObject(notFound);
    fake.close();
  });
});

describe("killGroup", () => {
  it("never signals the group again once it is gone", { timeout: 10_000 }, async () => {
    const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { detached: true, stdio: "ignore" });
    const kill = vi.spyOn(process, "kill");
    try {
      await killGroup(child);
      const calls = kill.mock.calls.length;
      await new Promise((done) => setTimeout(done, KILL_AFTER_MS + 300));
      expect(kill.mock.calls.length).toBe(calls);
    } finally {
      kill.mockRestore();
      child.kill("SIGKILL");
    }
  });
});

describe("agent/", () => {
  const file = (name: string) => readFile(fileURLToPath(new URL(`../../../agent/${name}`, import.meta.url)), "utf8");

  it("denies every built-in shell, file, web and subagent tool", async () => {
    const settings = JSON.parse(await file(".claude/settings.json"));
    for (const tool of ["Bash", "Read", "Edit", "Write", "NotebookEdit", "Glob", "Grep", "WebFetch", "WebSearch", "Task", "Agent"]) {
      expect(settings.permissions.deny).toContain(tool);
    }
    expect(settings.permissions.disableBypassPermissionsMode).toBe("disable");
    expect(settings.disableAllHooks).toBe(true);
    expect(await file("CLAUDE.md")).toBe("@AGENTS.md\n");
  });
});
