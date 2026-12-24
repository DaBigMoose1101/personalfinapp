ESCALATE

All five checks pass and I found nothing that must be fixed before merging. It needs you because this is the first
time the app itself starts a program that sends financial data to an outside company. The spec says that may need your
approval at merge, and I found no record of that approval in the job files.

## Question for you

**Is it OK for the dashboard to start Claude on your account and send Anthropic your messages and whatever financial
data Claude looks up?**

- Nothing starts or is sent until you send a chat message. The chat section says the data goes to Anthropic.
- Only made-up sample data is served today. The same path will carry real balances, merchants and transactions once a
  bank is connected.
- It uses your Claude sign-in, or `ANTHROPIC_API_KEY` if that is set, which may be billed. There is no spending limit.
- Claude can use all ten tools without asking. It can label transactions and save, replace or remove charts at once.
  Merchant rules still need your approval.
- Claude is given no shell, file or web tools, but there is no operating system sandbox. The process runs as you, so a
  flaw in Claude Code itself could still reach your files.

If yes, run `/factory approve 007-dashboard-chat`. If not, run `/factory rework 007-dashboard-chat <note>` and say what
to change (for example, "ask me before Claude changes labels or charts").

## Qwen

From `build.md`:
- First build: 32 functions, 29 passed first try, 3 were patched once, 0 fell back to Claude.
- Round 1: 5 more function patches, all right on the first try, none by Claude.
- Rework: no Qwen calls.

## Checks

1. **Reviews:** pass. All four files in `round-3/` start with `VERDICT: PASS`. The space above the chat error from
   `rework.md` is in the code, as one CSS line.
2. **Tests and clean tree:** pass. `npm test` in the worktree exits 0 (57 files, 1277 tests), and `git status --short`
   is empty afterwards.
3. **Acceptance criteria:** pass, from reading the code and the tests, with the limits below. `npm ci && npm test` also
   exits 0 in a scratch copy of the branch. The restriction tests run the real adapter and Claude program against a fake
   API, and none of the tests is skipped.
4. **Merge:** pass. `git merge-tree` exits 0.
5. **Only what the spec asks for:** pass. The additions beyond its text support its restrictions: setting the
   permission mode, turning off `CLAUDE.md` loading and Remote Control, treating `/commands` as text, and a result size
   setting on the MCP tools that stops Claude Code saving large results to disk.

## Not tested

- A real Claude account. All answers so far came from the fake API.
- That Remote Control is really off, which needs a real claude.ai sign-in. The setting is in the code.
- The running dashboard in a browser. The UI reviewer looked at a static copy of the chat in rounds 1 and 2. Nobody has
  seen the final spacing fix in a browser.
- The 30-second startup limit has no test of its own through `startClaude`; its timer helper is tested.

## Small things, not blocking

- New chat erases the conversation without confirming, and can take up to 30 seconds during a slow startup.
- Stop can take up to 5 seconds, with no feedback meanwhile.
- If a send fails while the app is still reachable, the reason disappears after about 2 seconds. Your text stays.
- Tool lines such as "Saved a chart" appear when the call starts, even if it then fails.
