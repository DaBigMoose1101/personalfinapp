# 007: Dashboard chat: build

## Summary

- `agent/`: `AGENTS.md`, `CLAUDE.md`, `.claude/settings.json`; `agent/.claude/settings.local.json` is ignored.
- `packages/shared/src`: `agent-tools.ts`, `chat.ts` (new), chat inputs in `agent-inputs.ts`.
- `packages/server/src`: `agent-process.ts`, `chat.ts`, `chat-api.ts` (new), the chat routes in `server.ts`, wiring in `main.ts`.
- `packages/web/src`: `chat.ts`, `ChatSection.tsx` (new), wiring in `App.tsx`, styles.
- README.md and `docs/architecture.md`.

### Dependencies

Names and repositories confirmed with `npm view`. `@agentclientprotocol/claude-agent-acp` **0.119.2** and
`@agentclientprotocol/sdk` **2.15.0**, both exact. The SDK's latest is 2.16.0, but the adapter depends on exactly 2.15.0, so
one copy is installed. The adapter brings Claude Code itself (a platform package of about 300 MB).

### Adapter options

`tools`, `settingSources`, `strictMcpConfig`, `persistSession` (under `_meta.claudeCode.options`) and
`_meta.claudeCode.toolName` have the names the spec gave.

### Where the real program needed more than the spec (please review)

Found by probing the real adapter against a fake API before writing the stubs:

1. **The user's default permission mode was applied** (`bypassPermissions` from `~/.claude/settings.json`), despite
   `settingSources: ["project"]`. `session/set_mode` `default` is now sent before any prompt.
2. **`~/.claude/CLAUDE.md` and parent folders' `CLAUDE.md` reached the model**, because the repository is inside the home
   folder. All CLAUDE.md loading is off (`CLAUDE_CODE_DISABLE_CLAUDE_MDS=1` in the options' `env`), and startClaude puts
   `agent/AGENTS.md` into the system prompt (`_meta.systemPrompt.append`). `agentEnv` is exactly as specified.
3. **`@path` mentions are expanded** (AC4's fallback applies). `CLAUDE_CODE_DISABLE_ATTACHMENTS` stops it, but also drops
   the MCP server's categorizing instructions, so it isn't used. A space is added after every `@` not preceded by an ASCII
   letter or digit. That is wider than "begins a word": `看。@path` expands too.
4. **Text starting with `/` runs as a command**, including the adapter's own `/plugin` (changes installed plugins) and
   `/remote-control` (lets claude.ai drive the session), which trim leading spaces. Such text now gets `Message: ` in front.
   The bubble in the dashboard still shows what was typed.
5. Remote Control is also turned off in the session's settings. No test covers this, as it needs a real claude.ai sign-in.

### Other choices

- Stop during startup ends the turn at once, never sends the message, and keeps the starting agent for the next one.
- New chat waits for the old agent to close, so during a slow startup it can take up to 30 seconds.
- Only ACP's "authentication required" (-32000) shows the sign-in message. An API 403 shows "stopped unexpectedly".

## Functions

| id | file | owner | security-sensitive |
|---|---|---|---|
| agent-env | `packages/server/src/agent-process.ts` | qwen | yes |
| our-tool-name | `packages/server/src/agent-process.ts` | qwen | yes |
| decide-permission | `packages/server/src/agent-process.ts` | qwen | yes |
| tool-name-from-meta | `packages/server/src/agent-process.ts` | qwen | yes |
| guard-input | `packages/server/src/agent-process.ts` | qwen | yes |
| with-deadline | `packages/server/src/agent-process.ts` | qwen | no |
| to-chat-error | `packages/server/src/agent-process.ts` | qwen | yes |
| spawn-adapter | `packages/server/src/agent-process.ts` | qwen | yes |
| kill-group | `packages/server/src/agent-process.ts` | qwen (1 patch) | yes |
| connect-client | `packages/server/src/agent-process.ts` | qwen | yes |
| open-session | `packages/server/src/agent-process.ts` | qwen | yes |
| start-claude | `packages/server/src/agent-process.ts` | qwen (1 patch) | yes |
| chat-state | `packages/server/src/chat.ts` | qwen | no |
| chat-add-message | `packages/server/src/chat.ts` | qwen | no |
| chat-add-text | `packages/server/src/chat.ts` | qwen | no |
| chat-new-slot | `packages/server/src/chat.ts` | qwen | no |
| chat-discard | `packages/server/src/chat.ts` | qwen | yes |
| chat-finish | `packages/server/src/chat.ts` | qwen | no |
| chat-run-turn | `packages/server/src/chat.ts` | qwen | yes |
| chat-send | `packages/server/src/chat.ts` | qwen | no |
| chat-stop | `packages/server/src/chat.ts` | qwen | yes |
| chat-reset | `packages/server/src/chat.ts` | qwen | yes |
| chat-close | `packages/server/src/chat.ts` | qwen | yes |
| create-chat | `packages/server/src/chat.ts` | qwen | no |
| apply-chat | `packages/server/src/chat-api.ts` | qwen (1 patch) | yes |
| respond-to-chat | `packages/server/src/server.ts` | qwen (1 patch) | yes |
| create-app-chat | `packages/server/src/main.ts` | qwen | yes |
| stop-app | `packages/server/src/main.ts` | qwen | yes |
| request-chat | `packages/web/src/chat.ts` | qwen | yes |
| use-chat | `packages/web/src/chat.ts` | qwen (1 patch) | yes |
| chat-log | `packages/web/src/ChatSection.tsx` | qwen (1 patch) | yes |
| chat-section | `packages/web/src/ChatSection.tsx` | qwen (1 patch) | no |
| create-mcp-server | `packages/mcp/src/server.ts` | qwen (1 patch) | yes |

`sessionMeta` in `agent-process.ts` (the restriction options) is skeleton, written by Claude. **Security-sensitive.**

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm ci && npm test`, run in the worktree. Existing test changes are listed under Tests |
| 2 | yes | `agent-restrictions.test.ts` "is offered exactly the ten app tools" |
| 3 | yes | same file, "cannot use a shell, files, the web, subagents or another server" |
| 4 | yes | "does not attach files named with @"; `guardInput` tests |
| 5 | yes | "ignores the user's Claude settings, and reads agent/AGENTS.md" |
| 6 | yes | "reads the sample accounts through the app, keeping none under HOME" |
| 7 | yes | `agent-process.test.ts` "agentEnv (AC7)" |
| 8 | yes | "ourToolName and decidePermission (AC8)"; "decides from the request's metadata or the earlier tool_call, never the title" |
| 9 | yes | `chat.test.ts` |
| 10 | yes | `chat-http.test.ts` |
| 11 | yes | the two "leaves no process" tests (close, and SIGTERM to the app). Linux only (`/proc`) |
| 12 | yes | `packages/mcp/src/tool-names.test.ts` |
| 13 | yes | `packages/web/src/chat.test.tsx` |
| 14 | yes | `bundle.test.ts` passes; `git status` clean after the run; docs updated |

The restriction tests are never skipped and need no sign-in or network.

## Tests

`npm test`: exit 0, type check clean, **57 test files and 1277 tests passed** (after review round 1; `npm ci` was last run before the round, and dependencies are unchanged). The project has no linter.

Existing tests changed, all because the dashboard now has a chat or the server a new dependency:

- `main.test.ts`: the temporary project also links `node_modules/@agentclientprotocol`.
- `App`, `changes`, `live`, `main` web tests: `fetch` is wrapped with `chat-stub.ts`, which answers `/api/chat` with an empty chat.
- Two expected heading lists gained "Ask Claude" (`App.test.tsx`, `changes.test.tsx`).

A few new tests passed against the stubs, because they check constants or config (chat input schemas, tool names, `agent/`
files) or checks that already existed (wrong Host or Origin).

Not done: no run against a real Claude account, and the dashboard was not looked at in a real browser.

## Review responses

### Round 1

Each fix has a test that failed first.

| Review, item | What was done |
|---|---|
| Code 1: retry loop after unmount | Every request checks `signal.aborted` after its await and then does nothing |
| Code 2: older POST reply replaces a newer one | `send`, `stop`, `reset` take their number before the await |
| Code 3, UX 1: no retry after a failed send | A failed send goes through the same path as other replies, so a GET follows in 2 s and Stop appears if Claude is working. That GET also clears the 409 text, as the spec's "a failed request sets `problem`, and polling retries" implies |
| Code 4 (also a UX suggestion): typed text erased | Functional `setText` |
| UX 2: focus lost with Stop and New chat | Both buttons focus the textarea; so does Stop disappearing while focused |
| Security 1: large tool results saved to disk | All ten tools declare `_meta["anthropic/maxResultSizeChars"] = 500000`. New restriction tests look under `HOME` before `close()`: one result of about 55 KB, one of about 220 KB, and six of about 90 KB in one turn. No file holds the data and the model gets all of it |
| UI 1, 2 | Margins on `.chat-working` and the form; no margin on the status text |
| UI 3 | `.chat-log:empty` has no border or padding |
| UI 4 | Textarea padding, radius and `resize: vertical` |
| UI 5 | `cursor: default`, and the opacity override is gone |

The UI changes are CSS only. No test covers them and **they were not checked in a browser**.

Suggestions taken: `killGroup` clears its SIGKILL timer (code and security; with a test); an applied reply drops a
pending retry; New chat resets the log's follow-the-end flag; AC6 also searches `HOME` for the user's message; README
mentions Claude Code's own small files; muted color for tool lines.

Suggestions not taken: ignoring a second Ctrl-C during shutdown (the security review saw no orphans after two); a test
for the 30 s startup timeout (needs an injectable timeout or a slow real start); confirm on New chat, "Stopping..." and
progress for New chat, different tool wording, an example question, an always-mounted status region, a length counter,
and the other styling ideas. These change or add to what the spec describes.

One mistake of mine while writing the tests: one new test returned `stop()`'s promise into a synchronous `act`, which
broke every later render in the file. The test was corrected; the product code was not involved.

### Round 2 and rework

Code, security and UX passed with no required changes. UI asked for one change, which `rework.md` also asks for.

| Item | What was done |
|---|---|
| Rework, UI 1: no space above the chat error | `.chat-error` added to the rule that gives the form and the working row `margin-top: 0.75rem` |

CSS only, so no test covers it and it was **not checked in a browser**. `npm test` afterwards: exit 0, 57 test files and
1277 tests passed. No Qwen calls. The round 2 suggestions were not taken up.

## Qwen

32 functions: 29 passed first try, 3 were patched once (`start-claude` type errors, `apply-chat` two test failures and a
type error, `respond-to-chat` a type error), 0 fell back to Claude. One `implement` call moved to the background at the
tool's time limit and the next two started while it was still running. They wrote different files, and all finished OK.

Round 1: 5 more function patches (`use-chat`, `chat-log` and `chat-section` in one brief, `kill-group`,
`create-mcp-server`), all right on the first try, none by Claude. `create-mcp-server` got markers for this.
