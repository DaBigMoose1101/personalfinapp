# Build: 002 File storage, schemas and sample data

## Summary
- `packages/shared/src/schemas.ts` (new): zod 4 schemas and types; `exports` now has `./schemas`; `index.ts` does not import it.
- `packages/server/src/storage.ts`, `sample.ts`, `sample-data.ts` (new), `config.ts` (`resolveDataDir`).
- Root `sample-data` script and README `Development` section.
- `zod` added to `@finapp/shared` as specified, and also to `@finapp/server`, which imports its types in storage.ts.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| resolve-data-dir | packages/server/src/config.ts | qwen | yes |
| data-set-dir | packages/server/src/storage.ts | qwen | yes |
| invalid-value-message | packages/server/src/storage.ts | qwen | yes |
| write-file-atomic | packages/server/src/storage.ts | qwen | yes |
| read-data-file | packages/server/src/storage.ts | qwen | yes |
| write-data-file | packages/server/src/storage.ts | qwen | yes |
| transaction-file-name | packages/server/src/storage.ts | qwen | yes |
| list-transaction-months | packages/server/src/storage.ts | qwen | yes |
| read-transactions | packages/server/src/storage.ts | qwen | yes |
| write-transactions | packages/server/src/storage.ts | qwen | yes |
| local-date | packages/server/src/sample.ts | qwen | no |
| create-random | packages/server/src/sample.ts | qwen | no |
| parse-day | packages/server/src/sample.ts | qwen | no |
| format-day | packages/server/src/sample.ts | qwen | no |
| coverage-start | packages/server/src/sample.ts | qwen | no |
| next-due-date | packages/server/src/sample.ts | qwen | no |
| random-cents | packages/server/src/sample.ts | qwen | no |
| make-entry | packages/server/src/sample.ts | qwen | no |
| pair-entries | packages/server/src/sample.ts | qwen | no |
| checking-entries | packages/server/src/sample.ts | qwen | no |
| payment-entries | packages/server/src/sample.ts | qwen | no |
| card-entries | packages/server/src/sample.ts | qwen | no |
| interest-entries | packages/server/src/sample.ts | qwen | no |
| is-pending | packages/server/src/sample.ts | qwen | no |
| to-records | packages/server/src/sample.ts | qwen | no |
| sample-accounts | packages/server/src/sample.ts | qwen | no |
| sample-liabilities | packages/server/src/sample.ts | qwen | no |
| generate-sample-data | packages/server/src/sample.ts | qwen | no |
| write-sample-data | packages/server/src/sample.ts | qwen | yes |
| sample-data-main | packages/server/src/sample-data.ts | qwen | yes |

The schemas in schemas.ts are declarations written by Claude. They decide what outside data is accepted, so review them as security-sensitive.

## Acceptance criteria
| AC | status | shown by |
|---|---|---|
| AC1 | met | `npm ci && npm test` exits 0; no existing test file changed |
| AC2 | met | packages/shared/src/schemas.test.ts |
| AC3 | met | data-dir.test.ts; storage.test.ts `dataSetDir`; sample.test.ts `localDate` (child process with fixed TZ) |
| AC4 | met | storage.test.ts: round-trips all four files, missing files, sorted transactions |
| AC5 | met | storage.test.ts: bad JSON, schema failure, line-number cases with a planted marker, including as a record key |
| AC6 | met | storage.test.ts: refuses invalid values; rename failure leaves no .tmp |
| AC7 | met | storage.test.ts: mode assertions |
| AC8 | met | storage.test.ts `malformed months` |
| AC9 | met | sample.test.ts, three dates |
| AC10 | met | sample.test.ts: bills, payroll, pairs, interest, pending |
| AC11 | met | sample.test.ts: balances recomputed, checked at each day end |
| AC12 | met | sample.test.ts `payoff inputs on 2026-12-22` |
| AC13 | met | sample-data.test.ts (success via `npm run --silent` and `node`, rerun, relative path) |
| AC14 | met | README.md `Development`; tests use temp directories with HOME redirected; `git status` clean |

## Tests
`npm test` (type check, then vitest; dependencies unchanged since the `npm ci` run in the first round): exit 0, 12 test files and 313 tests passed. The project has no linter.

Before implementation all storage, data-dir, sample and sample-data tests failed (112 of 112). The schema tests passed against the skeleton, because schemas are declarations with no stubs.

One test was wrong and was fixed: the bills table in sample.test.ts listed shopping (6th, 17th, 24th) and entertainment (7th, 21st) as separate rows with the same text, so each row rejected the other days. Rows now take a list of days.

## Choices where the spec was open
- "Plus one dining on `today`" is read literally: a Tuesday, Friday or Sunday `today` has two dining purchases.
- New tests for `resolveDataDir` are in data-dir.test.ts so existing test files stay unchanged.

## Spec conflict, resolved in round 1
The spec gives a path rule for error messages and also says they never include file contents. For `labels.json` and `rules.json` the path starts with a record key (a transaction id or merchant name). The privacy rule wins: a leading string segment is shown as `*` (`rules.json is damaged: invalid value at *`, `labels.json ... at *.category`). Array files start with a number, so their paths, including `0.balanceCents`, are unchanged. A later single-object data file would need this revisited, since its field names would also show as `*`.

## Review responses
### Round 1
- Security, required change 1 (record keys in error messages): fixed in `invalidValueMessage` (`storage.ts`), comment updated, spec conflict recorded above. Added six read-and-write cases for `RULES_FILE` and `LABELS_FILE` in `storage.test.ts`; all six failed before the fix.
- Code, UI and UX reviews passed with no required changes. Non-blocking suggestions were not applied, including the `__proto__` record key that zod drops silently (security suggestion 1), which the labeling job should handle when it starts writing rules, and the float rounding in sample interest (code suggestion 1), which later money math should not copy.

## Qwen
30 functions: 20 passed first try, 10 passed after patching (`invalid-value-message` twice, the second for round 1), 0 fell back to Claude. The patches were for type errors, a temporary file left behind on rename failure, and a wrong mulberry32.
The `sample-3` brief failed twice with a llama server HTTP 500 (unparseable tool-call JSON), the second time after writing 3 of 5 functions; the other 2 were sent as `sample-4`.
