import { PassThrough, Readable, Writable } from "node:stream";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import * as acp from "@agentclientprotocol/sdk";
import type { PermissionOption, SessionUpdate } from "@agentclientprotocol/sdk";
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import { describe, expect, it, vi } from "vitest";
import {
  agentEnv, connectClient, decidePermission, guardInput, KILL_AFTER_MS, killGroup, makePrivateFolder, ourToolName,
  removePrivateFolder, startAgent, toChatError, toolNameFromMeta, withDeadline,
} from "./agent-process.ts";
import { AGENT_PROFILES } from "./agent-profiles.ts";
import { ChatError, NOT_STARTED, SIGN_IN, SignInError } from "./chat.ts";

describe("agentEnv for Claude (020 AC8)", () => {
  it("copies only the allowed, non-empty names and adds the three fixed ones", () => {
    const source = {
      HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t",
      CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "http://x", CLAUDE_CODE_OAUTH_TOKEN: "o",
      PLAID_SECRET: "s", PLAID_CLIENT_ID: "i", FINAPP_DATA_DIR: "/d", FINAPP_PORT: "1", NODE_OPTIONS: "--require x",
      CLAUDE_CODE_EXECUTABLE: "/evil", SHELL: "/bin/sh", https_proxy: "p", ENABLE_TOOL_SEARCH: "true",
    };
    const copy = { ...source };
    expect(agentEnv("claude", source)).toEqual({
      HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t",
      CLAUDE_CONFIG_DIR: "/c", ANTHROPIC_API_KEY: "k", ANTHROPIC_BASE_URL: "http://x", CLAUDE_CODE_OAUTH_TOKEN: "o",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_TOOL_SEARCH: "false",
    });
    expect(source).toEqual(copy);
  });

  it("leaves out empty and unset values", () => {
    expect(agentEnv("claude", { HOME: "", PATH: undefined, USER: "u" })).toEqual({
      USER: "u",
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1", ENABLE_TOOL_SEARCH: "false",
    });
  });
});

const EVERY_SECRET = {
  HOME: "/h", PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C", TMPDIR: "/t", CLAUDE_CONFIG_DIR: "/c",
  ANTHROPIC_API_KEY: "a-key", ANTHROPIC_BASE_URL: "http://a", CLAUDE_CODE_OAUTH_TOKEN: "o",
  GEMINI_API_KEY: "g-key", GOOGLE_GEMINI_BASE_URL: "http://g", GOOGLE_API_KEY: "x", GOOGLE_APPLICATION_CREDENTIALS: "/x",
  OPENAI_API_KEY: "o-key", OPENAI_BASE_URL: "http://o", XAI_API_KEY: "x-key", PLAID_SECRET: "s", PLAID_CLIENT_ID: "i",
  FINAPP_DATA_DIR: "/d", FINAPP_PORT: "1", NODE_OPTIONS: "--require x", GEMINI_CLI_HOME: "/evil", GEMINI_SYSTEM_MD: "/evil",
  GEMINI_CLI_SYSTEM_SETTINGS_PATH: "/evil", GEMINI_SANDBOX: "true", https_proxy: "p", SHELL: "/bin/sh",
};

describe("agentEnv for Gemini (020 AC8)", () => {
  it("is exactly the few shared names, its own key and address, its private folders and its switches", () => {
    const source = { ...EVERY_SECRET };
    expect(agentEnv("gemini", source, "/private")).toEqual({
      PATH: "/p", USER: "u", LOGNAME: "l", LANG: "en", LC_ALL: "C",
      GEMINI_API_KEY: "g-key", GOOGLE_GEMINI_BASE_URL: "http://g",
      HOME: "/private/home", GEMINI_CLI_HOME: "/private/home", TMPDIR: "/private/tmp",
      GEMINI_CLI_SYSTEM_SETTINGS_PATH: "/private/home/no-system-settings.json",
      GEMINI_CLI_SYSTEM_DEFAULTS_PATH: "/private/home/no-system-defaults.json",
      GEMINI_CLI_NO_RELAUNCH: "true", GEMINI_TELEMETRY_ENABLED: "false", GEMINI_SANDBOX: "false",
    });
    expect(source).toEqual(EVERY_SECRET);
  });

  it("leaves out empty values", () => {
    const env = agentEnv("gemini", { PATH: "", USER: undefined, GEMINI_API_KEY: "k", GOOGLE_GEMINI_BASE_URL: "" }, "/private");
    expect(env).not.toHaveProperty("PATH");
    expect(env).not.toHaveProperty("USER");
    expect(env).not.toHaveProperty("GOOGLE_GEMINI_BASE_URL");
    expect(env.GEMINI_API_KEY).toBe("k");
  });

  it("refuses to run it with the user's own folders", () => {
    expect(() => agentEnv("gemini", EVERY_SECRET)).toThrow();
    expect(() => agentEnv("gemini", EVERY_SECRET, "")).toThrow();
  });

  it("gives Claude none of Gemini's", () => {
    const env = agentEnv("claude", EVERY_SECRET);
    for (const name of ["GEMINI_API_KEY", "GOOGLE_GEMINI_BASE_URL", "OPENAI_API_KEY", "XAI_API_KEY", "PLAID_SECRET", "NODE_OPTIONS"]) {
      expect(env).not.toHaveProperty(name);
    }
  });
});

describe("the private folder", () => {
  it("is new, readable only by the user, with home, tmp, work and the files", async () => {
    const dir = await makePrivateFolder([{ path: "home/.x/settings.json", content: "{}" }]);
    try {
      expect(dir.startsWith(join(tmpdir(), "finapp-agent-"))).toBe(true);
      for (const name of ["", "home", "tmp", "work", "home/.x"]) expect((await stat(join(dir, name))).mode & 0o777, name).toBe(0o700);
      expect((await stat(join(dir, "home/.x/settings.json"))).mode & 0o777).toBe(0o600);
      expect(await readFile(join(dir, "home/.x/settings.json"), "utf8")).toBe("{}");
      expect(await readdir(join(dir, "work"))).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("is removed when a file can't be written", async () => {
    const root = await mkdtemp(join(tmpdir(), "finapp-priv-"));
    const before = process.env.TMPDIR;
    process.env.TMPDIR = root;
    try {
      await expect(makePrivateFolder([{ path: "tmp", content: "x" }])).rejects.toThrow(/EISDIR/);
      expect(await readdir(root)).toEqual([]);
    } finally {
      if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before;
      await rm(root, { recursive: true, force: true });
    }
  });

  it("can be removed, and removing nothing or twice is fine", async () => {
    const dir = await makePrivateFolder([]);
    await writeFile(join(dir, "tmp", "a"), "x");
    await removePrivateFolder(dir);
    await expect(stat(dir)).rejects.toThrow(/ENOENT/);
    await removePrivateFolder(dir);
    await removePrivateFolder(undefined);
  });

  it("ignores a deletion that fails", async () => {
    const root = await mkdtemp(join(tmpdir(), "finapp-priv-"));
    await writeFile(join(root, "file"), "x");
    await expect(removePrivateFolder(join(root, "file", "below"))).resolves.toBeUndefined();
    await rm(root, { recursive: true, force: true });
  });
});

describe("startAgent without a key (020 AC8)", () => {
  it.each([{}, { GEMINI_API_KEY: "" }])("starts nothing and makes no folder: %j", async (env) => {
    const root = await mkdtemp(join(tmpdir(), "finapp-nokey-"));
    const before = process.env.TMPDIR;
    process.env.TMPDIR = root;
    try {
      // agentDir does not exist: the missing key must be noticed before anything is read.
      const error = await startAgent("gemini", {
        env, dataDir: root, agentDir: join(root, "none"), onText: () => {}, onTool: () => {}, onExit: () => {},
      }).then(() => undefined, (e: unknown) => e);
      expect(error).toBeInstanceOf(SignInError);
      expect((error as Error).message).toBe("Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.");
      expect(await readdir(root)).toEqual([]);
    } finally {
      if (before === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = before;
      await rm(root, { recursive: true, force: true });
    }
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

const GEMINI = AGENT_PROFILES.gemini;
const GEMINI_NEAR_MISSES = [
  undefined, "", "run_shell_command", "read_file", "get_accounts", "mcp_personalfinapp_", "mcp_personalfinapp_get_accounts2",
  "mcp__personalfinapp__get_accounts", "mcp_personalfinapp2_get_accounts", "MCP_personalfinapp_get_accounts",
  "mcp_personalfinapp_Get_Accounts", " mcp_personalfinapp_get_accounts", "mcp_personalfinapp_get_accounts\n",
  "mcp_personalfinapp_request_bank_sign_in", "mcp_other_get_accounts", "mcp_personalfinapp_constructor",
];

describe("permissions for Gemini (020 AC9)", () => {
  it.each(AGENT_TOOL_NAMES)("knows %s by its prefix, and still refuses a request, as it is already allowed", (name) => {
    expect(ourToolName(`mcp_personalfinapp_${name}`, GEMINI.toolPrefix)).toBe(name);
    expect(ourToolName(`mcp__personalfinapp__${name}`, GEMINI.toolPrefix)).toBeUndefined();
    expect(decidePermission(`mcp_personalfinapp_${name}`, OPTIONS, GEMINI)).toEqual(selected("ro"));
  });

  it.each(GEMINI_NEAR_MISSES)("does not know %j", (name) => {
    expect(ourToolName(name, GEMINI.toolPrefix)).toBeUndefined();
    expect(decidePermission(name, OPTIONS, GEMINI)).toEqual(selected("ro"));
  });

  it("cancels when only _always options are offered", () => {
    const always = OPTIONS.filter((o) => o.kind.endsWith("_always"));
    for (const name of ["mcp_personalfinapp_get_accounts", "run_shell_command"]) {
      expect(decidePermission(name, always, GEMINI)).toEqual({ outcome: "cancelled" });
    }
  });

  it("refuses a title naming our tool with other structured data", async () => {
    const fake = fakeAdapter(GEMINI);
    const title = "mcp_personalfinapp_get_accounts";
    for (const toolCallId of ["run_shell_command__1", title, "x"]) {
      await expect(fake.ask({ toolCallId, title, _meta: { "gemini-cli": { mcp: { server_name: "personalfinapp", tool_name: "get_accounts" } } } }))
        .resolves.toEqual({ outcome: selected("ro") });
    }
    fake.close();
  });

  it("reports our calls once each from the call id, never from the title", async () => {
    const fake = fakeAdapter(GEMINI);
    const call = (toolCallId: string, kind = "tool_call") =>
      fake.update({ sessionUpdate: kind, toolCallId, title: "mcp_personalfinapp_save_chart__9" });
    await call("mcp_personalfinapp_get_accounts__a_1");
    await call("mcp_personalfinapp_get_accounts__a_1", "tool_call_update");
    await call("run_shell_command__a_2");
    await call("mcp_personalfinapp_get_accounts");
    await call("mcp_personalfinapp_list_charts__b__c");
    await tick();
    expect(fake.tools).toEqual(["get_accounts", "list_charts"]);
    fake.close();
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
    ["$50 on food?", "$50 on food?"],
    ["", ""],
  ])("turns %j into %j for Claude", (input, output) => {
    expect(guardInput(input, AGENT_PROFILES.claude.commandPrefixes)).toBe(output);
  });

  it.each([
    ["$about", "Message: $about"],
    ["  $about", "Message:   $about"],
    ["\n$x", "Message: \n$x"],
    ["\u00a0\ufeff$x", "Message: \u00a0\ufeff$x"],
    ["/clear", "Message: /clear"],
    ["cost $5 @x", "cost $5 @ x"],
  ])("turns %j into %j for Gemini", (input, output) => {
    expect(guardInput(input, AGENT_PROFILES.gemini.commandPrefixes)).toBe(output);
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

describe("toChatError for Gemini", () => {
  it("names the agent, and keeps none of its details", () => {
    const signIn = toChatError(Object.assign(new Error("secret detail"), { code: 401 }), "gemini");
    expect(signIn).toBeInstanceOf(SignInError);
    expect(signIn.message).toBe("Gemini isn't signed in. Set GEMINI_API_KEY before npm start, then restart the app.");
    const other = toChatError(Object.assign(new Error("secret detail"), { code: 500 }), "gemini");
    expect(other).not.toBeInstanceOf(SignInError);
    expect(other.message).toBe("Gemini couldn't start. Try again.");
    expect(toChatError({ code: 401 }, "claude")).not.toBeInstanceOf(SignInError);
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
function fakeAdapter(profile = AGENT_PROFILES.claude) {
  const toAgent = new PassThrough();
  const fromAgent = new PassThrough();
  const texts: string[] = [];
  const tools: string[] = [];
  const connection = connectClient(
    { stdin: toAgent, stdout: fromAgent } as unknown as ChildProcess,
    { onText: (t) => texts.push(t), onTool: (n) => tools.push(n) },
    profile,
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
