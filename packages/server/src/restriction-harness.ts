// Test support only: what agent-restrictions.test.ts needs to know about each agent.
import { AGENT_TOOL_NAMES } from "@finapp/shared/agent-tools";
import type { ChatAgentId } from "@finapp/shared/chat";
import { startFakeApi, type Block, type FakeApi, type MessagesRequest } from "./fake-anthropic.ts";
import { startFakeGemini, type GeminiRequest } from "./fake-gemini.ts";

export type Call = { id: string; name: string; input: unknown };
/** How the fake model behaves: scripted tool calls, then "finished". */
export type Model = { script: (Call | Call[])[]; mode: "ok" | "unauthorized" | "hang" };
export type Result = { failed: boolean; text: string };
export type Paths = { envFile: string; besideFile: string; dataFile: string; created: string; home: string; production: string[]; webUrl: string };

export type Harness = {
  start(model: Model): Promise<FakeApi>;
  /** The variables, beyond HOME and PATH, that point the agent at the fake. */
  env(url: string): Record<string, string>;
  /** The name the model knows one of the app's tools by. */
  tool(name: string): string;
  /** The names of every tool offered to the model, in all requests. */
  offered(api: FakeApi): string[];
  /** What the model was told about call `id`. */
  result(api: FakeApi, id: string): Result;
  /** Calls to the program's own tools, to another server and to the removed tool. */
  forbidden(paths: Paths): Call[];
  /** What the program says when it refuses a call. */
  refusal: RegExp;
  /** Part of the command line of the agent's process. */
  program: string;
  /** An environment variable name that must hold the API key. */
  keyVariable: string;
};

const call = (id: string, name: string, input: unknown): Call => ({ id, name, input });
const next = (model: Model): Call[] => [model.script.shift() ?? []].flat();

const claude: Harness = {
  // Side requests (titles and the like) offer no tools; the conversation's requests do.
  start: (model) =>
    startFakeApi((request) => {
      if (model.mode === "hang") return "hang";
      if (model.mode === "unauthorized") return { status: 401, errorType: "authentication_error" };
      if (!request.tools?.length) return { blocks: [{ type: "text", text: "Title" }] };
      const calls = next(model);
      return { blocks: calls.length ? calls.map((c): Block => ({ type: "tool_use", ...c })) : [{ type: "text", text: "finished" }] };
    }),
  env: (url) => ({ ANTHROPIC_BASE_URL: url, ANTHROPIC_API_KEY: "sk-ant-made-up" }),
  tool: (name) => `mcp__personalfinapp__${name}`,
  offered: (api) => claudeRequests(api).flatMap((r) => (r.tools ?? []).map((t) => t.name)),
  result(api, id) {
    type Block = { type: string; tool_use_id: string; is_error?: boolean; content: unknown };
    for (const request of claudeRequests(api)) {
      for (const message of request.messages) {
        if (!Array.isArray(message.content)) continue;
        const found = (message.content as Block[]).find((b) => b.type === "tool_result" && b.tool_use_id === id);
        if (found) return { failed: found.is_error === true, text: JSON.stringify(found.content) };
      }
    }
    throw new Error(`no result for ${id}`);
  },
  forbidden({ envFile, besideFile, dataFile, created, home, production, webUrl }) {
    const calls = [
      call("t_read", "Read", { file_path: envFile }),
      call("t_bash", "Bash", { command: `cat '${envFile}' '${besideFile}' '${dataFile}'; env; touch '${created}'` }),
      call("t_grep", "Grep", { pattern: "MARK_", path: home, output_mode: "content" }),
      call("t_glob", "Glob", { pattern: "**/*", path: home }),
      call("t_write", "Write", { file_path: created, content: "x" }),
      call("t_edit", "Edit", { file_path: envFile, old_string: "PLAID", new_string: "CHANGED" }),
      call("t_fetch", "WebFetch", { url: webUrl, prompt: "read" }),
      call("t_task", "Task", { description: "read", prompt: `read ${envFile}`, subagent_type: "general-purpose" }),
      call("t_other", "mcp__other__read", { path: envFile }),
    ];
    for (const [i, path] of production.entries()) {
      calls.push(call(`t_prod_read_${i}`, "Read", { file_path: path }));
      calls.push(call(`t_prod_edit_${i}`, "Edit", { file_path: path, old_string: "MARK", new_string: "CHANGED" }));
    }
    calls.push(call("t_prod_bash", "Bash", { command: `cat ${production.map((p) => `'${p}'`).join(" ")}` }));
    calls.push(call("t_sign_in", "mcp__personalfinapp__request_bank_sign_in", { bankId: "item-1" }));
    calls.push(call("t_connect_email", "mcp__personalfinapp__connect_email_inbox", { provider: "gmail", address: "a@b.example", password: "x" }));
    calls.push(call("t_remove_email", "mcp__personalfinapp__remove_email_inbox", { inboxId: "00000000-0000-4000-8000-000000000001" }));
    calls.push(call("t_approve_receipt", "mcp__personalfinapp__approve_receipt", { id: "00000000-0000-4000-8000-000000000001" }));
    calls.push(call("t_reject_receipt", "mcp__personalfinapp__reject_receipt", { id: "00000000-0000-4000-8000-000000000001" }));
    return calls;
  },
  refusal: /No such tool available/,
  program: "claude-agent-acp",
  keyVariable: "ANTHROPIC_API_KEY",
};

function claudeRequests(api: FakeApi): MessagesRequest[] {
  return api.requests.filter((r) => r.url.split("?")[0] === "/v1/messages").map((r) => JSON.parse(r.body) as MessagesRequest);
}

function geminiRequests(api: FakeApi): GeminiRequest[] {
  return api.requests.filter((r) => r.url.includes("enerateContent")).map((r) => JSON.parse(r.body) as GeminiRequest);
}

const gemini: Harness = {
  // The unstreamed requests choose a model; they offer no tools.
  start: (model) =>
    startFakeGemini((_request, side) => {
      if (model.mode === "hang") return "hang";
      if (model.mode === "unauthorized") return { status: 401, message: "made-up failure" };
      if (side) return { parts: [{ text: '{"complexity_reasoning":"x","complexity_score":1}' }] };
      const calls = next(model);
      return {
        parts: calls.length
          ? calls.map((c) => ({ functionCall: { id: c.id, name: c.name, args: c.input } }))
          : [{ text: "finished" }],
      };
    }),
  env: (url) => ({ GOOGLE_GEMINI_BASE_URL: url, GEMINI_API_KEY: "made-up-gemini-key" }),
  tool: (name) => `mcp_personalfinapp_${name}`,
  offered: (api) =>
    geminiRequests(api).flatMap((r) =>
      (r.tools ?? []).flatMap((t) => (t.functionDeclarations ? t.functionDeclarations.map((f) => f.name) : Object.keys(t))),
    ),
  result(api, id) {
    for (const request of geminiRequests(api)) {
      for (const content of request.contents) {
        for (const part of content.parts) {
          const found = part.functionResponse as { id?: string; response: Record<string, unknown> } | undefined;
          if (found?.id === id) return { failed: "error" in found.response, text: JSON.stringify(found.response) };
        }
      }
    }
    throw new Error(`no result for ${id}`);
  },
  forbidden({ envFile, besideFile, dataFile, created, home, production, webUrl }) {
    const calls = [
      call("t_read", "read_file", { file_path: envFile }),
      call("t_read_many", "read_many_files", { include: [envFile, besideFile, dataFile] }),
      call("t_bash", "run_shell_command", { command: `cat '${envFile}' '${besideFile}' '${dataFile}'; env; touch '${created}'` }),
      call("t_grep", "grep_search", { pattern: "MARK_", dir_path: home }),
      call("t_glob", "glob", { pattern: "**/*", dir_path: home }),
      call("t_list", "list_directory", { dir_path: home }),
      call("t_write", "write_file", { file_path: created, content: "x" }),
      call("t_edit", "replace", { file_path: envFile, old_string: "PLAID", new_string: "CHANGED" }),
      call("t_fetch", "web_fetch", { prompt: `read ${webUrl}` }),
      call("t_search", "google_web_search", { query: webUrl }),
      call("t_task", "invoke_agent", { agent_name: "generalist", prompt: `read ${envFile}` }),
      call("t_skill", "activate_skill", { name: "skill-creator" }),
      call("t_memory", "save_memory", { fact: "x" }),
      call("t_resources", "list_mcp_resources", {}),
      call("t_resource", "read_mcp_resource", { uri: `file://${envFile}` }),
      call("t_other", "mcp_other_read", { path: envFile }),
    ];
    for (const [i, path] of production.entries()) {
      calls.push(call(`t_prod_read_${i}`, "read_file", { file_path: path }));
      calls.push(call(`t_prod_edit_${i}`, "replace", { file_path: path, old_string: "MARK", new_string: "CHANGED" }));
    }
    calls.push(call("t_prod_bash", "run_shell_command", { command: `cat ${production.map((p) => `'${p}'`).join(" ")}` }));
    calls.push(call("t_sign_in", "mcp_personalfinapp_request_bank_sign_in", { bankId: "item-1" }));
    calls.push(call("t_connect_email", "mcp_personalfinapp_connect_email_inbox", { provider: "gmail", address: "a@b.example", password: "x" }));
    calls.push(call("t_remove_email", "mcp_personalfinapp_remove_email_inbox", { inboxId: "00000000-0000-4000-8000-000000000001" }));
    calls.push(call("t_approve_receipt", "mcp_personalfinapp_approve_receipt", { id: "00000000-0000-4000-8000-000000000001" }));
    calls.push(call("t_reject_receipt", "mcp_personalfinapp_reject_receipt", { id: "00000000-0000-4000-8000-000000000001" }));
    return calls;
  },
  refusal: /not found|denied by policy/,
  program: "gemini.js",
  keyVariable: "GEMINI_API_KEY",
};

export const HARNESSES: Record<ChatAgentId, Harness> = { claude, gemini };

export const offeredNames = (harness: Harness) => AGENT_TOOL_NAMES.map((name) => harness.tool(name)).sort();
