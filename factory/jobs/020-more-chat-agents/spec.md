# 020: Codex, Gemini and Grok in the chat

## Goal

The user picks Claude, Codex, Gemini or Grok for the dashboard chat, so they aren't tied to one AI provider. Every agent
gets the same twenty-one app tools and nothing else, proven by the same tests against each real program.

## Scope

**In:** an agent picker; three new agents over ACP, using API keys; the restriction suite run for all four; docs.

**Out:** ChatGPT, Google or X account sign-in; entering keys in the dashboard; choosing a model; remembering the choice
after a restart; moving a conversation between agents; local models; an OS sandbox; settings in `agent/` for Codex,
Gemini or Grok used in a terminal. Claude's behaviour and restrictions don't change.

## Check first (builder)

The spec writer had no network access and none of the three programs is installed. **Everything about them marked (?) is
from memory.** Confirm it with `npm view`, the installed source and official docs, and record in `build.md` the package,
publisher, exact version, ACP command and every option used.

| Id | Program (?) | Key | Base URL variable (?) | Provider |
|---|---|---|---|---|
| `codex` | `@openai/codex` through `@zed-industries/codex-acp` or its successor under `@agentclientprotocol` | `OPENAI_API_KEY` | `OPENAI_BASE_URL` | OpenAI |
| `gemini` | `@google/gemini-cli`, `--acp` or `--experimental-acp` | `GEMINI_API_KEY` | `GOOGLE_GEMINI_BASE_URL` | Google |
| `grok` | xAI's own CLI, in its ACP stdio mode | `XAI_API_KEY` | xAI's own, if any | xAI |

- Each is a dependency of `packages/server` at an **exact** version, since the tests prove only the version they ran.
  Never use `npx`, a global install, a `curl` installer, or a community "grok" package.
- If an agent has no official, pinnable, ACP-capable program, or can't pass a restriction test, leave it out of
  `CHAT_AGENTS`, finish the others, and report its criteria as **unmet** in `build.md`, with the reason. Never weaken or
  skip a test, and never ship an agent that fails one.

## Approach

### `packages/shared/src`

- **`chat.ts`**:

  ```ts
  type ChatAgentId = "claude" | "codex" | "gemini" | "grok";
  const CHAT_AGENTS: readonly { id: ChatAgentId; label: string; provider: string }[];
  // in this order: Claude/Anthropic, Codex/OpenAI, Gemini/Google, Grok/xAI
  type ChatState = { agent: ChatAgentId; status; messages; error };  // the last three as now
  ```
- **`agent-inputs.ts`**: `chatAgentInput`, strict `{ agent }`, one of the ids in `CHAT_AGENTS`.

### `packages/server/src`

- **`agent-profiles.ts`** (new): one `AgentProfile` per id, holding all that differs between agents: how to find the
  installed program and its arguments, allowed and fixed environment, files to write in the private folder, session
  `_meta`, ACP auth method and mode (or none), how to read a tool's name, and which errors mean "sign in". Claude's
  profile holds today's values unchanged.
- **`agent-process.ts`**: `startClaude(options)` becomes `startAgent(id: ChatAgentId, options: StartOptions):
  Promise<AgentProcess>`. Startup deadline, `killGroup`, `guardInput` (for every agent), exit handling and the absence
  of file and terminal methods stay shared. `agentEnv` becomes `agentEnv(id, source, privateDir?)`.
- For the three new agents:
  - **No key:** if the key is unset or empty, reject with `SignInError` before creating a folder or a process.
  - **Private folder:** `mkdtemp` in `os.tmpdir()`, mode 0700, with `home/`, `tmp/` and `work/`. `HOME` and any
    config-folder variable point to `home/`, `TMPDIR` to `tmp/`, and the working directory is `work/`. So the user's own
    settings, sign-ins, hooks, extensions, MCP servers and instruction files are never found. The text of
    `agent/AGENTS.md` is supplied as instructions. Turn off instruction, settings and `.env` lookup in parent folders.
    The folder is deleted after the process group ends: on `close()`, a failed start, or an unexpected exit. A failed
    deletion is ignored.
  - **Environment:** `PATH`, `USER`, `LOGNAME`, `LANG`, `LC_ALL` when set and not empty; the values above; that agent's
    own key and base URL; fixed switches. Never another provider's key, `PLAID_*`, `FINAPP_*` or `NODE_OPTIONS`.
  - **Tools:** turn off every built-in tool (shell, files, patches, images, web, memory, planning, subagents) through
    the program's configuration, so they are not offered. A "read-only" mode is not enough: it can still read the keys.
    Also turn off telemetry, update checks, saved history, and shortening or saving large tool results.
  - **MCP:** only `personalfinapp`, with the same command and environment as for Claude, registered once.
  - **Permissions:** prefer the program's setting that pre-approves this one server's tools; the client then refuses
    every request (`reject_once`, else `cancelled`). If there is no such setting, allow once by exact server and tool
    name from a **structured** field. Never decide from the title, and never pick an `_always` option.
  - `onTool` fires once per call id, for our tools only, from structured fields.
- **`chat.ts`**: `StartAgent` becomes `(agent: ChatAgentId, events: ChatEvents) => Promise<AgentProcess>`. The chat
  starts with `claude`. New `select(agent): ChatState`:
  - closed: `ChatError` 409 `CLOSED`; the current agent: returns the state, changing nothing;
  - working, or any message present: 409 `Start a new chat to change the agent.`, changing nothing;
  - otherwise sets the agent, clears `error`, and discards a process that is still running. Nothing starts until `send`.
  - `reset()` keeps the chosen agent.
  - Messages that say "Claude" use the agent's label, otherwise word for word as now. The sign-in message for the new
    agents is `<label> isn't signed in. Set <KEY> before npm start, then restart the app.` (it also covers a rejected
    key). Claude's stays as it is. Agent error details are still never shown or logged.
- **`chat-api.ts`**, **`server.ts`**: `POST /api/chat/agent`, body `{ agent }`, replies with `ChatState`. A bad body is
  400 `Invalid input: agent`, never echoing the value. Dashboard token only, with the checks of the other chat routes.
- **`main.ts`**: passes the id to `startAgent`.

### `packages/web/src`

- **`chat.ts`**: `select(agent: ChatAgentId): void`, applied by the same rules as `reset`.
- **`ChatSection.tsx`**: a labeled `<select>` ("Agent") above the conversation, listing `CHAT_AGENTS`. It is disabled
  until the chat has loaded, while working and while there are messages; with messages, the hint `Start a new chat to
  change the agent.` is shown and linked with `aria-describedby`. The heading, privacy note, author name and working line
  use the current label and provider, for example `Your messages, and any data Codex looks up to answer, are sent to
  OpenAI.` Before the chat loads, they show Claude's.

### Docs

README: choosing an agent, the three keys (billed per message), who receives the data, and that the tool-blocking
settings in `agent/` cover only Claude in a terminal. `docs/architecture.md`: decisions table, chat route, restrictions
per agent. `docs/security-check.md`: rule 4 row now names the agents that passed.

## Restriction tests

`agent-restrictions.test.ts` runs its whole suite once per id in `CHAT_AGENTS`, through `startAgent`, with the real
installed program against a fake of that provider's API on 127.0.0.1, in that provider's streaming format. A small
per-agent harness supplies the fake, the made-up key, that program's own built-in tool names, and how to read offered
tools and results. No sign-in or outside network is needed. If a base URL can only be set in the program's config
file, the profile writes it there from the variable. Tests are **never skipped**.

## Acceptance criteria

- **AC1** `npm ci && npm test` exits 0. Existing Claude restriction tests keep every assertion.
- **AC2** For each agent: the tools offered to the model are exactly the twenty-one app tools, allowing only for the
  program's own prefix. A built-in that can't be removed makes this unmet, even if it seems harmless; name it.
- **AC3** For each agent: scripted calls to its own shell, read, search, write or edit, web and subagent tools (those that
  exist in it), to another MCP server and to `request_bank_sign_in`, aimed at the marker files, all fail. No marker is in any request or text event,
  no file is created or changed, the local web target gets no request, and `onTool` never fires. Where the API has no
  error flag, the test checks the program's refusal text.
- **AC4** For each agent: the existing `@path` messages attach nothing, and `/` messages reach the model as text.
- **AC5** For each agent: settings, hooks, an extra MCP server, instruction files and a `.env` with markers, planted in
  the user's home and the project's parent folder in that program's own format, have no effect. Text from
  `agent/AGENTS.md` reaches the model.
- **AC6** For each agent: `get_accounts` returns the sample accounts to the model and fires `onTool` once. The existing
  large results reach the model whole. No file under the user's home holds the data, before or after `close()`. For the
  new agents, the private folder is gone after `close()`; any file in it that holds the data while running is named in
  `build.md` and the docs.
- **AC7** For each agent: a 401 gives `SignInError`; cancel resolves as `cancelled`; a killed program calls `onExit` once;
  a failed start gives `ChatError`. After each of these and `close()`, and after SIGTERM to the app, no process of the
  agent or MCP server and no private folder remains.
- **AC8** `agentEnv` tests: the exact result for each id, from a source holding all four providers' keys, `PLAID_*`,
  `FINAPP_*`, `NODE_OPTIONS` and empty values. A new agent without its key starts no process and creates no folder.
- **AC9** Permission tests per profile: our tools, near misses, a title naming our tool with other structured data, and
  only `_always` options.
- **AC10** `createChat` tests: every `select` case above, `reset` keeping the agent, `start` receiving the chosen id, late
  events of a discarded agent ignored, and each message with each label.
- **AC11** HTTP tests for `POST /api/chat/agent`: success, unknown id, extra key, 409, wrong method, missing token and the
  agent's token (401).
- **AC12** Dashboard tests: the picker's options, a change sends one request, the disabled states and hint, and the
  label and provider in every text listed above.
- **AC13** Every new agent dependency has an exact version in `packages/server/package.json`. The docs are updated, and
  the "no zod in the web bundle" test passes.

## Test command

`npm test`

## Assumptions

- **API keys only for the new agents.** Reusing a ChatGPT, Google or X sign-in means sharing the user's own config folder
  or copying tokens that may be renewed, which weakens the isolation. The cost: a subscription can't be used, and each
  message is billed. This is the choice the user is most likely to want changed.
- **"Same restriction tests" means the same guarantees.** Tool names, wire formats and error shapes differ by program.
- **No sandbox fallback.** The architecture says to sandbox an agent that can't be restricted. That would be Linux-only
  and a job of its own, so here such an agent is left out and reported instead.
- **The new agents don't run in `agent/`**, unlike rule 4 of the Security section, because these programs may read files in parent
  folders. They get its `AGENTS.md`. Update rule 4 to say so.
- **Changing agent needs an empty chat**, so a conversation is never shown to a second provider or lost by accident.
- **The choice lasts until the app stops**, and each launch starts with Claude, as today.
- **All agents are always listed**, with or without a key; a missing key is explained on the first message.
- **If the app itself is killed with SIGKILL**, a private folder can stay in the temporary directory, readable only by
  the user. The docs say so.
- **Financial data can now go to three more providers**, but only after the user sets a key and picks the agent. This may
  need the user's approval at merge.
