ESCALATE

The code does what the spec asks and every check passed. I found no blocking defect and recommend no rework. I escalate
because merging makes real bank data available to the app for the first time, and the spec leaves some of its risks "for
the approver to weigh". A person should accept those, not me.

## Question for the human

Do you accept these for real data, so that this can merge?

1. **The chat with real data.** What Claude looks up (balances, transactions, merchants, debts) goes to Anthropic. The chat
   still has no OS sandbox and no spending limit. `factory/approvaldecisions.md` (job 007) says to revisit both before
   production Plaid; this job only documents them as accepted risks.
2. **Plain-text storage.** Production access tokens and financial data are protected only by file permissions and any disk
   encryption the computer has.
3. **Slots that can't be regained.** Plaid's docs are ambiguous about whether exchanging a duplicate bank's token, which the
   app does only to remove it, uses one of the 10 slots that not exchanging would have saved. The spec requires the exchange,
   and the dashboard warns against picking a connected bank.

If yes, merge as is. If the sandbox or spending limit must come first, hold this job. Merging alone connects nothing:
the default stays `sample`, and production needs `FINAPP_DATA_SET=production`, a production secret and a user's click.

## Qwen counts (from build.md)
23 functions: 19 passed first try, 4 patched once, 0 fell back to Claude.

## Checks
1. **Reviews:** pass. All four files in `round-2/` start with `VERDICT: PASS`, with no required changes.
2. **Tests:** pass. I ran `npm test`: type check clean, 117 files, 2660 tests. `git status --short` is clean before and after.
   The round 2 code review saw one failure in five runs ("Port already in use" in `main.test.ts`), which it traced to an
   older test helper.
3. **Acceptance criteria:** met, from reading the changed code and docs and most of the changed tests.
   - AC1 to AC5: no package or lockfile change; exact set names; each secret goes only to its own address, with no fallback;
     the other set's files stay unchanged; 730 days, with only transactions and liabilities.
   - AC6 to AC8: a slot is recorded before the exchange and counted once, also when its write fails. `removeItem` is called
     only for a duplicate or a failed save, and `close()` doesn't cancel it. Exposed or damaged files block all requests and writes.
   - AC9, AC10: production starts with a temporary `HOME` and shows no key; marker secrets appear in no tested reply, output or data file.
   - AC11, AC12: the warning step, slot count, texts and agent notice match the spec.
   - AC13: `docs/security-check.md` covers the eight rules and the agent rule and says what wasn't checked; README and
     architecture are updated. I ran `npm audit --omit=dev`: 0 vulnerabilities.
   - AC14 to AC17 (your rule that the AI has no access to the bank account): the sign-in tool and route are gone, and a
     search finds their names only in tests. Twenty-one tools remain, and calling each one makes no Plaid call. The agent's
     reply has no id, link or slots, and its token gets 401 on `/api/banks`. An agent you start yourself in a terminal outside
     `agent/` can still read your files; the docs say so.
   - AC18: the dashboard's "Sign in again" is kept and its tests pass.
4. **Merge:** clean. `git merge-tree --write-tree main factory/019-production-plaid` exits 0.
5. **Scope:** nothing the spec doesn't call for. The small spacing rules came from the round 1 UI review.

## Untested
- Real Plaid, sandbox or production: Hosted Link on the Trial plan, `/item/remove`, and revoking at `my.plaid.com`. Try the
  sandbox, including a renewal, before connecting a real bank.
- The dashboard in a real browser.

## Known minor issues, not blocking
- If connecting a new bank fails at the exchange, the message doesn't say that a slot was used or to check `my.plaid.com`.
  Plaid may then hold a connection the app has no token for. Worth a follow-up before using many slots.
- A damaged items or slots file gives no next step. Don't delete either: the items file has the only copy of the tokens.
- With the slot warning open, "Sign in again" hides it, and it can reappear and take focus afterwards.
- `createPlaidClient` still defaults to the sandbox address. The app always passes the address, so nothing is wrong today.
