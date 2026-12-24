ESCALATE

Every check passed and I found no blocking defect. I escalate only because the job adds a new third party (Plaid)
and stores credentials, which need a person's go-ahead. The spec expected this. No rework is recommended.

## Question for the human

Do you approve merging a feature, off by default, that in sandbox mode sends your Plaid keys to `https://sandbox.plaid.com`
and keeps bank access tokens in plain text in `~/.config/personalfinapp/plaid-items.sandbox.json` (mode 0600), knowing it
has never been run against the real Plaid sandbox?

What approving accepts:
- Only made-up sandbox data is involved. The address is fixed in the code; production can't be selected.
- The app contacts Plaid only with `FINAPP_DATA_SET=sandbox` and keys in `.env`. Sample stays the default.
- Tests used a fake Plaid, so a mismatch with the real API would show only when the user tries it with their own keys.
- A bank can't be disconnected or signed in to again. Starting over deletes local files and doesn't revoke access at Plaid.

## Qwen counts (from build.md)

43 functions. First build: 27 of 42 passed first try, 15 patched (at most 2 patches each). Review round 1: 1 added
(passed first try), 2 patched once each. 0 written by Claude.

## Checks

1. **Reviews:** pass. All four files in `round-2/` start with `VERDICT: PASS`.
2. **Tests:** pass. `npm test` exits 0 in the worktree (64 files, 1567 tests) and `git status --short` is empty. `npm ci`
   and `npm test` also pass in a fresh clone of the branch.
3. **Acceptance criteria:** met. I read all the new non-test source and matched it to the spec. For the tests I read the
   list of names, and in full only the write-failure and token-marker tests. AC14's documents are updated.
4. **Merge:** pass. `merge-tree` exits 0.
5. **Scope:** pass. Extra files are `bank-api.ts` (the routes' work, like `chat-api.ts`) and `fake-plaid.ts` (test
   support). No new dependency, and the Content-Security-Policy is unchanged.

## Not blocking, for a later job

- `packages/web/src/banks.test.tsx:148` expects minutes `:00`, so it fails in time zones with a half-hour offset. I confirmed
  this with `TZ=Asia/Kolkata`. Only the test is wrong, not the app.
- Nothing changes on the page after "Connect a bank" is pressed until Plaid replies.
- Before production: call `/item/remove` when a token can't be saved, revoke access when starting over, check the items
  file's mode when reading it, and change the MCP notice that says the data is made up.
