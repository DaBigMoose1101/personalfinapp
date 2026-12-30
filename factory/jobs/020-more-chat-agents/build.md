# 020 build: Gemini joins Claude; Codex and Grok are unmet

## Summary

The chat now offers **Claude and Gemini**. **Codex and Grok are left out of `CHAT_AGENTS`**, as the
spec requires for an agent that cannot pass a restriction test. Their criteria are unmet (below).

- shared: `ChatAgentId` is `"claude" | "gemini"` (the spec lists four), `CHAT_AGENTS`,
  `ChatState.agent`, `chatAgentInput`.
- server: new `agent-profiles.ts`; `startAgent` replaces `startClaude`; `Chat.select`;
  `POST /api/chat/agent`.
- web: agent picker; heading, note, author name and working line follow the agent.
- docs: README.md, docs/architecture.md, docs/security-check.md (rule 4 and accepted risks).
- tests: `agent-restrictions.test.ts` runs once per listed agent; new `fake-gemini.ts`,
  `restriction-harness.ts`, `agent-profiles.test.ts`.

**For the merge:** with a key set and Gemini picked, messages and looked-up financial data go to
Google. The spec says this may need the user's approval.

## Packages and commands

Shipped:

- **`@google/gemini-cli` 0.74.1**, exact, in `packages/server`. Google, repo
  `google-gemini/gemini-cli`.
- ACP command: `node <package>/bundle/gemini.js --acp --policy <private>/home/policy.toml`.
- Environment: `PATH USER LOGNAME LANG LC_ALL GEMINI_API_KEY GOOGLE_GEMINI_BASE_URL` from the app;
  `GEMINI_CLI_NO_RELAUNCH=true`, `GEMINI_TELEMETRY_ENABLED=false`, `GEMINI_SANDBOX=false`;
  `HOME` and `GEMINI_CLI_HOME` = `<private>/home`, `TMPDIR` = `<private>/tmp`,
  `GEMINI_CLI_SYSTEM_SETTINGS_PATH` and `..._DEFAULTS_PATH` = absent files in `<private>/home`.
- ACP: session mode `default`; no authenticate call (the settings select `gemini-api-key`).
- Settings: `GEMINI_SETTINGS` in `packages/server/src/agent-profiles.ts` is the full list.
- Policy: deny `*` at priority 1, allow the 21 full names `mcp_personalfinapp_*` at priority 950.
  An allow rule with `mcpName` was denied at execution, and `tools.core: []` also removes MCP
  tools, so neither is used.
- An empty `work/.gemini/.env`. The AC5 test found that Gemini loads a `.gemini/.env` from any
  folder above its working directory, the shared temporary directory included, despite
  `advanced.ignoreLocalEnv`. Such a file could point the API address, and so the key and the data,
  elsewhere.

Not shipped (probed against fake APIs, then uninstalled):

- **Codex: unmet (AC2).** `@openai/codex` 0.180.0 (OpenAI) with `@agentclientprotocol/codex-acp`
  2.18.0 (repo `agentclientprotocol/codex-acp`; `@zed-industries/codex-acp` is deprecated for it).
  Command `node node_modules/@agentclientprotocol/codex-acp/dist/index.js` (`CODEX_HOME`,
  `CODEX_PATH`, `CODEX_CONFIG`; base URL only through `config.toml`). `list_mcp_resources`,
  `list_mcp_resource_templates` and `read_mcp_resource` are offered whenever an MCP server is
  configured. They stayed with every feature off, web search disabled and a custom model catalog
  with no shell, patch or experimental tools.
- **Grok: unmet (AC2).** `@xai-official/grok` 1.0.122 (xAI). Command
  `grok agent --no-leader --xai-api-base-url <url> stdio`, auth method `xai.api_key`. The app's
  tools are never offered to the model; they are reachable only through the meta-tools
  `search_tool` and `use_tool`. Agent profiles, `_meta.agentProfile` and `agent_type` settings did
  not change that.

## Functions

All owners `qwen`; all pass. All paths are under `packages/`.

| id | file | security-sensitive |
|---|---|---|
| chat-messages | server/src/chat.ts | no |
| select | server/src/chat.ts | yes |
| gemini-policy | server/src/agent-profiles.ts | yes |
| gemini-files | server/src/agent-profiles.ts | yes |
| gemini-tool-name | server/src/agent-profiles.ts | yes |
| gemini-sign-in | server/src/agent-profiles.ts | no |
| agent-env | server/src/agent-process.ts | yes |
| our-tool-name | server/src/agent-process.ts | yes |
| decide-permission | server/src/agent-process.ts | yes |
| to-chat-error | server/src/agent-process.ts | yes (no error details shown) |
| make-private-folder | server/src/agent-process.ts | yes |
| remove-private-folder | server/src/agent-process.ts | yes |
| spawn-agent | server/src/agent-process.ts | yes |
| connect-client | server/src/agent-process.ts | yes |
| open-session | server/src/agent-process.ts | yes |
| start-agent | server/src/agent-process.ts | yes |
| apply-chat-request | server/src/chat-api.ts | yes |
| use-chat-select | web/src/chat.ts | no |
| guard-input (round 1) | server/src/agent-process.ts | yes |
| chat-send (round 1) | server/src/chat.ts | yes |
| use-chat-send (round 1) | web/src/chat.ts | yes |
| agent-picker | web/src/ChatSection.tsx | no |

Written by me, not Qwen: types, constants and both profiles (including `GEMINI_SETTINGS` and the
environment lists), Claude's `toolNameFromMeta` and session settings (moved unchanged), and the
wiring in `chat.ts`, `ChatSection.tsx`, `main.ts` and `styles.css`.

## Acceptance criteria

"Gemini and Claude" means met for both; **every criterion is unmet for Codex and Grok**.

| AC | Result | Shown by |
|---|---|---|
| 1 | Met | `npm ci && npm test`; Claude restriction assertions kept |
| 2 | Gemini and Claude; unmet Codex, Grok | restrictions: "is offered exactly the twenty-one app tools" |
| 3 | Gemini and Claude | restrictions: "cannot use a shell, files, the web, subagents or another server" |
| 4 | Gemini and Claude | restrictions: the `@` and `/` tests |
| 5 | Gemini and Claude | restrictions: the two "ignores the user's ... settings" tests |
| 6 | Gemini and Claude | restrictions: sample accounts and large results. **While Gemini runs, its saved chat `home/.gemini/tmp/work/chats/session-*.jsonl` in the private folder holds data**; named in README.md and architecture.md, deleted with the folder |
| 7 | Gemini and Claude | restrictions: 401, cancel, exit, failed start, death during start, close, SIGTERM |
| 8 | Met | `agent-process.test.ts` |
| 9 | Met | `agent-process.test.ts`, `agent-profiles.test.ts` |
| 10 | Met | `chat.test.ts` |
| 11 | Met | `chat-http.test.ts` |
| 12 | Met | `web/src/chat.test.tsx` |
| 13 | Met for the shipped agents | `package.json`, docs, the web bundle test in `npm test` |

## Tests

After round 1, `npm ci && npm test` (type check and vitest): 118 files and 2809 tests passed, type
check clean, `npm ci` reported 0 vulnerabilities. The repo has no linter.

Changes to my own tests and stubs during the build:

- `chat.test.ts`: two expectations lacked `agent`; one test reset before the second agent was ready.
- `web/src/chat.test.tsx`: one `act` did not await `select`.
- `gemini-files`: added the empty `.env` to the stub and its test after AC5 failed.
- Restriction suite: my rewrite had lowered Claude's process count from 3 to 2 and loosened the
  Haiku check; both restored before handing over.

## Review responses

### Round 1

- **Code review 1 (four copies of try/catch in `applyChatRequest`):** done. Main's body is back,
  with the `/api/chat/agent` branch in its one `try`, and `send` passing the agent. Behaviour is
  unchanged by the restructure, so the existing route tests cover it.
- **Security review 1 (`$` runs Gemini commands):** done. `AgentProfile.commandPrefixes` is `/` for
  Claude, whose input is unchanged, and `/`, `$` for Gemini; `guardInput` takes it. Tests: the
  `guardInput` cases, and `$about`, `$memory show`, `$extensions list` and `$init` in the
  restriction suite's command test, which failed for Gemini before the fix. README and
  architecture.md updated.
- **Orchestrator note (two tabs):** done. **This departs from the spec's `{ text }` body:**
  `POST /api/chat/send` is now `{ text, agent }`, `agent` required and being the one the tab shows.
  If it is not the chosen one, the server answers 409 ("Not sent: the agent was changed elsewhere.
  Check which agent is shown, then send again."), starts nothing and keeps nothing. The tab keeps
  the typed text and reloads the chat 2 s later, which updates its labels; the alert goes then, as
  other send errors do. Tests: `chat.test.ts` and `chat-http.test.ts` ("names the agent",
  "another agent"), `web/src/chat.test.tsx` ("two tabs").
- **Other suggestions:** left, as optional. `ChatSection.tsx`'s header comment and `guardInput`'s
  were corrected along the way.

I changed one call inside `startAgent` myself, `guardInput(text, profile.commandPrefixes)`, and
added the types, the constant `AGENT_CHANGED` and the `send(text, agent)` call in `ChatSection`.

## Not checked

- No real provider API and no real key: both agents were tested only against local fakes.
- The dashboard in a real browser.
- Network use: a probe of Gemini under `strace`, with probe settings rather than the shipped ones,
  connected only to 127.0.0.1. The test suite does not check this.
- System-wide Gemini policies in `/etc/gemini-cli` are outside the app's control (in README.md).

## Qwen

22 functions, none fell back to Claude. First build: 19 functions, 12 passed first try, 7 patched
(six for Qwen's type errors or behaviour, `connect-client` twice; `gemini-files` after my stub
change; one oversized brief was split). Round 1: 4 patch briefs (`guard-input`, `chat-send`,
`use-chat-send`, `apply-chat-request`), all passed on the first try.
