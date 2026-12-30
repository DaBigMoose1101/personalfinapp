VERDICT: PASS

`npm test` passes in the worktree (type check clean; 118 files, 2809 tests). I did not rerun
`npm ci` or probe the real Gemini CLI by hand again.

Round 1's required change is fixed: `applyChatRequest` has main's single `try`/`catch` again, with
only the `/api/chat/agent` branch added and `send` passing the agent.

The new round-1 rework is correct. `send` refuses a mismatched agent before it changes or starts
anything, the input schema requires `agent`, and the stale tab keeps its text and reloads. The `$`
prefix applies to Gemini only, and its tests would fail without it. The departure from the spec's
`{ text }` body is explained in `build.md` and is sound.

Codex and Grok are left out and reported as unmet, as the spec requires for an agent that fails a
restriction test. I did not reproduce those two probes.

## Required changes

None.

## Suggestions

Still open from round 1, all optional:

- `packages/server/src/chat.ts` (`chatMessages`): every agent but Claude gets Gemini's sign-in text.
  A `Record<ChatAgentId, string>` would make a third agent fail the type check instead.
- `packages/server/src/agent-restrictions.test.ts`: the AC5 tests and the `$` cases are chosen by
  `id === ...`, so a new agent would silently get none. The AC6 loop over `holders` passes when empty.
- `packages/server/src/agent-process.ts` (`startAgent`, `handleExit`): after an agent exits by itself
  nothing awaits `end()`, so a shutdown in that short window could leave the private folder.
- `ourToolName`, `decidePermission` and `connectClient` still default to Claude's profile.
