# 008: Plaid sandbox, build

## Summary

Branch `factory/008-plaid-sandbox`: `198735e` (skeleton and tests), `0a1745f` (implementation and docs).
Review round 1: `b125178`. FACTORY markers are still in. No new dependencies; `package-lock.json` is unchanged.

- **Shared:** `plaid-map.ts` (Plaid records to the app's), `banks.ts` (types), `Overview.dataSet`.
- **Server:** `plaid-files.ts`, `plaid-client.ts`, `bank-sync.ts`, `banks.ts`, `bank-api.ts` (the routes' work, like
  `chat-api.ts`; not named in the spec), `fake-plaid.ts` (test support). Changes in `config.ts`, `overview.ts`,
  `server.ts`, `main.ts`.
- **Web:** `banks.ts`, `BanksSection.tsx`, changes in `App.tsx` and `styles.css`.
- **Other:** MCP `NOTICE`, `.gitignore`, README, `docs/architecture.md`.

**The flow was not tried against the real Plaid sandbox.** That needs the user's keys. Everything ran against fakes.

## Plaid API check

Checked against plaid.com/docs (link, items, accounts, transactions, liabilities, Hosted Link, errors). The endpoints,
request fields and reply fields match the spec. Notes:

- The Hosted Link address is `hosted_link_url` (the app's own `createLink` result calls it `url`).
- Hosted Link no longer needs an account manager to enable it, and can be tested in Sandbox.
- A student loan's `account_id` can be null; such an entry is skipped.
- `/accounts/get` and error codes were not read field by field; all the codes the spec names appear in the docs.

## Choices where the spec was open

- "Repeat every 5 seconds, at most 12 times": the first sync plus up to 12 repeats (13 syncs). A failed sync counts as
  incomplete and is repeated too.
- A bank's accounts and debts are replaced at their old position in the file, not moved to the end, so that syncing one
  of two banks twice writes the same files.
- Clicking Cancel moves focus to "Connect a bank", since the Cancel button disappears.

## Functions

| id | file (under packages/) | owner | security-sensitive |
|---|---|---|---|
| `to-cents` | `shared/src/plaid-map.ts` | qwen | no |
| `map-account` | `shared/src/plaid-map.ts` | qwen | yes |
| `map-transaction` | `shared/src/plaid-map.ts` | qwen | yes |
| `map-liabilities` | `shared/src/plaid-map.ts` | qwen | no |
| `move-category` | `shared/src/plaid-map.ts` | qwen | no |
| `parse-data-set` | `server/src/config.ts` | qwen | yes |
| `data-set-of` | `server/src/overview.ts` | qwen | no |
| `read-plaid-keys` | `server/src/plaid-files.ts` | qwen | yes |
| `plaid-post` | `server/src/plaid-client.ts` | qwen | yes |
| `is-plaid-url` | `server/src/plaid-client.ts` | qwen | yes |
| `create-link` | `server/src/plaid-client.ts` | qwen | yes |
| `link-result` | `server/src/plaid-client.ts` | qwen | yes |
| `create-plaid-client` | `server/src/plaid-client.ts` | qwen | yes |
| `fetch-transactions` | `server/src/bank-sync.ts` | qwen | no |
| `fetch-liabilities` | `server/src/bank-sync.ts` | qwen | no |
| `fetch-bank` | `server/src/bank-sync.ts` | qwen | no |
| `next-labels` | `server/src/bank-sync.ts` | qwen | no |
| `changed-months` | `server/src/bank-sync.ts` | qwen | no |
| `replace-owned` | `server/src/bank-sync.ts` | qwen | no |
| `apply-bank-update` | `server/src/bank-sync.ts` | qwen | yes |
| `bank-error-message` | `server/src/banks.ts` | qwen | yes |
| `delay` | `server/src/banks.ts` | qwen | no |
| `banks-state` | `server/src/banks.ts` | qwen | yes |
| `banks-connect` | `server/src/banks.ts` | qwen | yes |
| `banks-cancel` | `server/src/banks.ts` | qwen | no |
| `banks-sync` | `server/src/banks.ts` | qwen | no |
| `banks-close` | `server/src/banks.ts` | qwen | no |
| `banks-track` | `server/src/banks.ts` | qwen | no |
| `banks-end-connect` | `server/src/banks.ts` | qwen | no |
| `banks-watch-link` | `server/src/banks.ts` | qwen | yes |
| `banks-finish-link` | `server/src/banks.ts` | qwen | yes |
| `banks-sync-one` | `server/src/banks.ts` | qwen | no |
| `banks-sync-all` | `server/src/banks.ts` | qwen | no |
| `create-banks` | `server/src/banks.ts` | qwen | yes |
| `apply-bank-request` | `server/src/bank-api.ts` | qwen | yes |
| `respond-to-banks` | `server/src/server.ts` | qwen | yes |
| `create-app-banks` | `server/src/main.ts` | qwen | yes |
| `request-banks` | `web/src/banks.ts` | qwen | yes |
| `use-banks` | `web/src/banks.ts` | qwen | no |
| `bank-row` | `web/src/BanksSection.tsx` | qwen | yes |
| `banks-section` | `web/src/BanksSection.tsx` | qwen | yes |
| `dashboard` | `web/src/App.tsx` | qwen | no |
| `format-date-time` | `web/src/format.ts` | qwen | no |

Wiring written by Claude outside any stub: a few lines in `handleRequest`, `main`, `stopApp` and `readOverview`, plus
types, constants, zod schemas, the `BankManager` fields and constructor, and styles.

## Acceptance criteria

| AC | Met | Shown by |
|---|---|---|
| 1 | yes | `npm ci`, then `npm test` exits 0; no dependency change |
| 2 | yes | `config.test.ts` (parseDataSet), `plaid-files.test.ts` |
| 3 | yes | `plaid-client.test.ts` |
| 4 | yes | `plaid-map.test.ts` |
| 5 | yes | `bank-sync.test.ts` |
| 6 | yes | `bank-sync.test.ts` (pending label, user label kept, money in and out) |
| 7 | yes | `bank-sync.test.ts` (unreadable file, failure at each of 7 writes, same sync twice) |
| 8 | yes | `banks.test.ts` |
| 9 | yes | `banks-http.test.ts` |
| 10 | yes | `banks-http.test.ts` (end to end with a fake Plaid), `main.test.ts`, `plaid-files.test.ts` (mode 0600) |
| 11 | yes | `main.test.ts` (HOME is inside the temporary project) |
| 12 | yes | `web/src/banks.test.tsx` |
| 13 | yes | CSP line unchanged; `bundle.test.ts` passes; `git status` clean after tests |
| 14 | yes | README.md, docs/architecture.md, .gitignore |

## Tests

`npm test` (type check, then vitest): exit 0, 64 files, 1567 tests passed (after review round 1). `npm run build` succeeds. The repo has no
linter.

Existing tests changed only for spec behaviour: `dataSet` in expected and fixture overviews, and "Sample data" to
"Test data" in the MCP notice. `main.test.ts` now gives each process a temporary `HOME` and clears `FINAPP_DATA_SET`.

One test was added after implementation, for a race found while diagnosing: cancel, then connect again while the first
link request is still in flight. It is in `banks.test.ts` ("a cancelled connect").

## Review responses

### Round 1 (`b125178`)

| Required change | Done |
|---|---|
| Code 1: a failed check replaced a failed action's message and never cleared | `useBanks` keeps the two messages in separate state; `problem` is the action's, else the check's. Tests added for connect, sync and cancel |
| Code 2: dead `applyResult` and leftover reasoning comments | `use-banks` was rewritten with one `apply` and one `send`, which also takes the suggestion to stop repeating the three actions |
| UI 1: no space below the Banks section | `.banks { margin-bottom: 2rem; }` in `styles.css`. Not checked in a browser |
| UI 2: "Last synced" date format | New `formatDateTime` in `format.ts` ("Dec 23, 2026, 3:04 PM", local time); test expectation updated |

Suggestions: also updated the stale comment on the MCP `NOTICE`. The others are not done: they go beyond the spec or
concern production (revoking tokens, `/item/remove`, checking the items file's mode, clearer next steps and a
"Connecting..." state, focusing the Plaid link).

## Qwen

43 functions: in the first build 27 of 42 passed first try and 15 were patched (at most 2 patches each). Round 1 added
`format-date-time` (passed first try) and patched `use-banks` and `bank-row` (once each). 0 written by Claude.

- The first `bank-sync` and `banks` briefs failed before writing anything: Qwen read large files and exceeded its 32k
  context. The briefs were split further, given the needed signatures, and told not to read files.
- Worth a reviewer's look, being the faults the tests caught: `applyBankUpdate` was first written outside the queue,
  and `watchLink` looped forever while Plaid was unreachable.
