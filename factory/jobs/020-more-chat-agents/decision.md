ESCALATE

The code I checked is sound and I found no defect that needs rework. A person should decide, for two reasons:

1. **New third party for financial data.** With `GEMINI_API_KEY` set and Gemini picked, messages and
   looked-up accounts, balances and transactions go to Google. The spec says this may need the
   user's approval at merge. Merging alone sends nothing: Claude stays the default.
2. **Only one of the three requested agents is delivered.** Codex and Grok are left out, so their
   criteria are unmet. The spec tells the builder to do exactly this when an agent can't be
   restricted, but the backlog item is ticked as if all three were added.

## Question for the human

Do you accept (a) Google receiving your messages and real financial data whenever you pick Gemini,
and (b) merging with Gemini only, with Codex and Grok not offered?

Before answering (a), check Google's current terms for your key. From memory, not verified here:
unpaid Gemini API use may be used to improve Google's products and seen by reviewers, while paid use
is not. The README says messages are billed to the key and does not mention this.

## Qwen counts (from build.md)

22 functions, none fell back to Claude. First build: 19 functions, 12 passed first try, 7 patched.
Round 1: 4 patch briefs, all passed on the first try.

## Checks

1. **Reviews: pass.** All four files in `round-2/` start with `VERDICT: PASS`. There is no `rework.md`.
2. **Tests: pass.** I ran `npm test` in the worktree: exit 0, type check clean, 118 files, 2809 tests.
   `git status --short` was empty before and after. I did not run `npm ci` itself, only its dry run.
3. **Acceptance criteria: met for Claude and Gemini, unmet for Codex and Grok.** I read the server,
   shared and web code and the tests behind AC2 to AC13.
   - Codex and Grok: AC2 fails by the builder's probes, which I did not reproduce. Codex always
     offers three MCP resource tools; Grok reaches our tools only through two meta-tools.
   - The Claude restriction assertions are kept, and no agent test is skipped.
   - AC6 has a weak check: the test on which private files hold data also passes if none is found.
     The saved chat location is therefore documented but not proven by that test.
4. **Merge: clean.** `git merge-tree --write-tree main factory/020-more-chat-agents` exits 0.
5. **Scope: one explained departure.** `POST /api/chat/send` now requires `agent`, where the spec
   implies `{ text }`. The orchestrator required it in round 1, so a stale tab can't send to a
   provider it isn't showing. I found nothing else outside the spec.

## Known and not blocking

- If Gemini exits by itself and the app is stopped during the short cleanup, the private folder, with
  the saved conversation, could stay in the temporary directory. Found by reading, not reproduced.
  The docs mention only SIGKILL and power loss.
- `@google/gemini-cli` brings two optional native packages with install scripts (`@github/keytar`,
  `node-pty`).
- Not tested by anyone: a real Gemini key or API, the dashboard in a browser, and the shipped
  Gemini settings' network traffic. No OS sandbox or spending limit, as documented.
