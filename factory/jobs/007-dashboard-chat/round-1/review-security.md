VERDICT: CHANGES

## Required changes

1. **`packages/server/src/agent-process.ts:145-159` (`sessionMeta`) and `packages/mcp/src/server.ts` (tool registration):
   a large tool result is written to disk outside the data directory.** When a tool result is over about 50,000
   characters, Claude Code saves all of it to
   `<HOME>/.claude/projects/<project>/<session>/tool-results/<id>.txt`, despite `persistSession: false`, and gives the
   model only a 2 KB preview.

   Reproduced with the real adapter and unchanged product code, in a scratch copy. `get_categories` isn't paged and
   lists up to 200 merchants. With 200 merchants of 60 characters and 3 past choices each, the report was 52,463
   characters:
   - The file existed while the chat was open. It had mode 0664 (umask 0002), inside a session folder with mode 0700.
   - A normal `close()` removed it. After the agent processes were killed with SIGKILL it **stayed on disk**.
     `killGroup` also uses SIGKILL when SIGTERM takes over 2 seconds.
   - The model can't read the file, so it answers from a cut-off list.

   This contradicts README ("Nothing of the conversation is saved") and the point of AC6. AC6 misses it because it only
   makes a small `get_accounts` call and only looks after a clean close. Typical results are smaller: 200 merchants of
   20 characters gave 30,463 characters and no file, and 100 transactions with 117-character texts gave about 47,600
   and no file.

   Fix: keep results from being saved. Adding `_meta: { "anthropic/maxResultSizeChars": 500000 }` to the tools'
   `registerTool` config worked in the same reproduction: no file, and the model got the whole result. Capping report
   sizes well below the limit would also work. Add a restriction test with a `get_categories` result over 50,000
   characters that checks, **before** `close()`, that no file under `HOME` holds a merchant name and that the model
   got the full result.

## Suggestions

1. **`agent-process.ts`, `killGroup`: the SIGKILL timer is never cleared.** When the group ends quickly the promise
   resolves, but 2 seconds later `process.kill(-pid, "SIGKILL")` still runs on a group id that is free for reuse. If the
   system had reused it, an unrelated process group of the user's would be killed. This is very unlikely, but it breaks
   the function's own contract. Keep the timer and clear it where the interval sees that the group is gone. No test
   covers this; one with a mocked `process.kill` would.
2. **AC6 test:** also search `HOME` for the text of the user's message. My probe found none, so it should pass now, and
   it would protect the README's promise when the adapter is upgraded.
3. **README:** Claude Code does leave small files in the user's home (`~/.claude.json`, MCP connection logs in
   `~/.cache/claude-cli-nodejs/`). The logs I read held tool names, times and paths, but no financial data.

## What was checked

- Read every new function body in `agent-process.ts`, `chat.ts`, `chat-api.ts`, `server.ts`, `main.ts`, web `chat.ts`
  and `ChatSection.tsx`, and the server tests. For the web tests I read the test names and the hostile-text case only.
- **Routes:** dashboard token required, the agent's token refused, Host and Origin checked first, body limit applied
  after the token check, no input echoed, `no-store` on replies from the chat handler.
- **Agent process:** environment allowlist, no shell or `PATH` lookup, exact tool-name match, the title never used,
  `_always` options never selected, error details dropped.
- **Web:** message text is only a React child; the token stays in a header.
- **Extra probes on the real adapter, all clean:** `a@/path`, `1@/path`, `x@"/path"`, `!cat path`, `# ...`, a
  zero-width space before `/plugin`, and `@path` inside bank text attached no file. `AGENTS.md` in the parent folder,
  home and `~/.claude`, a user skill, and parent `.claude/rules` didn't reach the model.
- **Orphans:** after SIGKILL of the app, and after two quick SIGINTs, all agent processes were gone within about 0.3 s.
- **Dependencies:** exact pins as the spec asks, official registry URLs with integrity hashes. I did not run `npm audit`
  or any other check against a vulnerability database.
- **Not checked:** Remote Control being off, which needs a real claude.ai sign-in (also untested by the builder).
