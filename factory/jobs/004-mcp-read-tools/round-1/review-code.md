VERDICT: CHANGES

`npm test` passes (type check clean, 34 files, 690 tests) and `git status` in the worktree stays clean.
Items 1 to 3 were reproduced with a scratch script; none of them is caught by the tests.

## Required changes

1. `packages/shared/src/bank-text.ts:16-34`: `cleanBankText` fails open. The `catch` returns the raw input,
   with no masking, no control-character removal and no truncation. It is reachable: on a 20,000,000-digit
   string something inside the `try` throws and all 20,000,000 digits come back unchanged. Such input is
   unlikely, but this is the masking function, and it must never hand back unmasked text.
   Fix: remove the `try`/`catch` so a failure becomes an error (the server already answers 500), or return a
   fixed placeholder that contains none of the input. Drop "Never throws" from the doc comment if it no longer holds.

2. `packages/shared/src/reports.ts:339` (`buildSide`): a small negative group (a refund) gets `share: "-0.0%"`.
   Example: on a card, a 100,000.00 purchase at A and a 1.00 refund from B, grouped by merchant, gives B
   `"-0.0%"`. The function's contract says "Never -0.0%" and build.md claims it holds.
   Fix: map `"-0.0"` to `"0.0"` (or round to tenths first and normalise `-0`), and add a test with that case.

3. `packages/server/src/agent-api.ts:41-54` (`parseQuery`): `?__proto__=x` is silently dropped and answers 200
   on `accounts` and `transactions`, but the spec requires unknown fields to give 400. `result[key] = value`
   on a plain object sets the prototype instead of a field, and the closing
   `Object.fromEntries(Object.entries(result))` does nothing. The doc comment asks for exactly the opposite.
   Fix: collect `[key, value]` pairs (with the number conversion applied) and call `Object.fromEntries` on them.
   Then check that the schema really rejects an own `__proto__` key, since zod may skip it. If it does, reject
   that key in `parseQuery` (return null). Add `__proto__=1` to the 400 cases in `agent-api.test.ts`.

4. `packages/server/src/agent-api.ts:75-78`: an unknown name with a repeated key (`bogus?a=1&a=2`) answers 400.
   The spec says any other name gives 404, and the doc comment lists that check first.
   Fix: check the name before parsing the query, and add the case to the tests.

5. `packages/shared/src/reports.ts:333`: `const share = ...` in `buildSide` is never used (and computes the
   first group's share in a confusing way). Delete it.

## Suggestions

- `agent-api.ts`: the four branches repeat the same parse, error-path and read code. A small table of
  `name -> { schema, report }` would remove about 40 lines and would also make item 4 natural.
- `reports.ts` (`transactionsReport`): `data.accounts.find` runs once per match and again per row. Build one
  `Map` of id to type, as `moneyFlowReport` does, and use it for the unknown-account check too.
- `server.ts` (`respondToApi`): `&& api.agentToken !== undefined` in `tokenToUse` repeats `isAgentPath`, and the
  `DataFileError` / "Internal error" handling is now written twice. One `try` around both routes would do.
- `server/src/main.ts`: moving `webRoot` into the `try` and replacing `console.error` with
  `process.stderr.write` are unrelated to this job.
- `server/src/main.ts`: only SIGINT and SIGTERM remove `agent-session.json`, as the spec says. Closing the
  terminal (SIGHUP) leaves it behind, so handling SIGHUP too would be a cheap follow-up.
