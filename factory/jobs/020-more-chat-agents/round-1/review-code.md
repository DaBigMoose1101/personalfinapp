VERDICT: CHANGES

`npm test` passes in the worktree (type check clean; 118 files, 2797 tests). I did not rerun `npm ci`.
I probed the real Gemini CLI against the fake API: 400 "API key not valid", 401 and 403 give the
sign-in message, and another 400 does not. I found no behaviour bug that blocks the merge.

## Required changes

1. `packages/server/src/chat-api.ts:456-514` (`applyChatRequest`): adding one route rewrote the whole
   function body. On main, a single `try`/`catch` mapped `ChatError` to a reply for every POST route.
   Now four identical copies of that `try`/`catch` exist, so a later change to error handling (in a
   security-sensitive function) has to be made four times, and a new route can miss it. The `invalid`
   helper was also rewritten for no reason. Fix: restore main's body and add only the
   `/api/chat/agent` branch inside the existing `try`:

       if (path === "/api/chat/agent") {
         const result = chatAgentInput.safeParse(data);
         if (!result.success) return { status: 400, body: "Invalid input: agent" };
         return { status: 200, body: JSON.stringify(chat.select(result.data.agent)) };
       }

## Suggestions

- `packages/web/src/chat.ts` (`send`): with two tabs open, an idle tab does not poll. If the other tab
  presses New chat and picks Gemini, the stale tab still says "sent to Anthropic", and its next message
  goes to Google. The spec fixes the send body as `{ text }`, so this is a follow-up: for example, send
  the expected agent and answer 409 on a mismatch, or reload the chat when the tab gets focus.
- `packages/server/src/chat.ts:74-77`: `signIn` gives Gemini's text to every agent that is not Claude.
  A third agent would silently be told to set `GEMINI_API_KEY`. A `Record<ChatAgentId, string>` would
  make the type check catch it.
- `packages/server/src/agent-restrictions.test.ts`: the AC5 tests are `if (id === ...)` blocks, so a
  new agent would get no AC5 test and nothing would fail. Moving the planting into the harness, which
  is a `Record<ChatAgentId, Harness>`, would prevent that.
- Same file, AC6: `for (const file of holders)` passes when `holders` is empty, so it does not show
  that the saved chat named in the docs is where the data is.
- `packages/server/src/agent-process.ts:499-501` with `chat.ts` `onExit`: after an agent exits by
  itself, nothing awaits `end()`. An app shutdown in that short window could leave the private folder.
- Stale wording: `ChatSection.tsx:1` ("Ask Claude" section) and the `guardInput` comment in
  `agent-process.ts:125-133`, which now applies to every agent.
- `ourToolName`, `decidePermission` and `connectClient` default to Claude's profile. Production code
  always passes one (or could), so requiring it would avoid a silent wrong default.
