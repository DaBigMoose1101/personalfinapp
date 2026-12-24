# 008: Plaid sandbox

## Goal

With Plaid sandbox keys, the user connects a test bank from the dashboard and sees its accounts, transactions and debts.
The app syncs at each launch and when the user presses Sync. This proves the bank pipeline before any real bank is used.

## Scope

**In:** choosing the sample or sandbox set; reading keys; connecting through Plaid Hosted Link; storing access tokens;
syncing accounts, transactions and liabilities; a Banks section; docs.

**Out:** production; disconnecting a bank or signing in to it again; two logins at one bank; investments and non-USD;
webhooks; scheduled sync; new MCP tools; showing liabilities in the dashboard.

## Approach

Keep the conventions: ESM, `.ts` import extensions, tests beside the code, no zod in the web bundle, no inline styles.
**No new dependencies**: call Plaid with `fetch`.

**Builder, check first:** the Plaid endpoints and field names below are from memory. Confirm them in Plaid's API docs, use
the real name where one differs, and record it in `build.md`. If the docs can't be reached, say so there.

### Choosing the data set

- `config.ts`: `parseDataSet(value: string | undefined): "sample" | "sandbox"`. `undefined` or `""` is `sample`. Anything
  else throws `RangeError("FINAPP_DATA_SET must be sample or sandbox")`.
- `Overview` gains `dataSet: "sample" | "sandbox"`. `readOverview` sets `sandbox` if `basename(dir)` is `sandbox`, else `sample`.
- In sample mode the app never reads Plaid files or contacts Plaid, and the bank routes are 404.

### `packages/server/src/plaid-files.ts` (new)

The config directory is `<home>/.config/personalfinapp`.

- `readPlaidKeys(configDir): Promise<{ clientId: string; secret: string }>`. Reads `PLAID_CLIENT_ID` and `PLAID_SECRET` from
  `.env` with `util.parseEnv`, trimmed; never from the process environment. Throws `PlaidSetupError`, never with file contents:
  - missing file, or a key missing or empty: `Add PLAID_CLIENT_ID and PLAID_SECRET to ~/.config/personalfinapp/.env, then restart the app.`
  - mode has any group or other bits: `Other users can read ~/.config/personalfinapp/.env. Run chmod 600 on it, then restart the app.`
  - any other read failure: `Couldn't read ~/.config/personalfinapp/.env.`
- `PLAID_ITEMS_FILE`: a `DataFile` named `plaid-items.sandbox.json`, in the config directory. It is an array, unique by
  `itemId`, of `{ itemId, accessToken, institutionId: string | null, institution: string }`. Use `readDataFile` and
  `writeDataFile` (mode 0600).

### `packages/server/src/plaid-client.ts` (new)

- `createPlaidClient({ keys, baseUrl? })`. `baseUrl` defaults to `https://sandbox.plaid.com`; only tests pass another, and no
  setting changes it. Each call is a JSON POST with the headers `PLAID-CLIENT-ID`, `PLAID-SECRET` and
  `Plaid-Version: 2020-09-14`, `redirect: "error"`, a 30-second limit and an `AbortSignal` parameter.
- `class PlaidError { code: string | null }`, with the fixed message `Plaid request failed`. `code` is Plaid's `error_code` if it matches
  `/^[A-Z_]{1,80}$/`, `UNREACHABLE` when the request fails or times out, else null (including a reply that fails its schema).
  Keys, tokens and reply bodies never appear in errors or logs.
- Replies are checked with **non-strict** zod schemas for the fields used. Plaid account, transaction and item ids must
  match `/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/`, because agents see ids outside `untrusted`.

| Method | Endpoint and details |
|---|---|
| `createLink()` | `/link/token/create`: `client_name: "Personal Finance"`, `language: "en"`, `country_codes: ["US"]`, `user.client_user_id: "local-user"`, `products: ["transactions"]`, `required_if_supported_products: ["liabilities"]`, `transactions.days_requested: 730`, `hosted_link: {}`. Returns `{ linkToken, url }`. `url` must be `https:` on `plaid.com` or a subdomain, else `PlaidError` null |
| `linkResult(linkToken)` | `/link/token/get`. The first `link_sessions[].results.item_add_results[]` gives `{ status: "done", publicToken, institutionId, institution }` (name missing: `Bank`). Otherwise `ended` if any session has `finished_at`, else `waiting` |
| `exchange(publicToken)` | `/item/public_token/exchange`: `{ itemId, accessToken }` |
| `accounts`, `liabilities`, `refresh` | `/accounts/get`, `/liabilities/get`, `/transactions/refresh` |
| `transactionPage(accessToken, cursor)` | `/transactions/sync`, `count: 500`; no `cursor` field when null |

Never request the Auth or Transfer products, and never call `/accounts/balance/get`.

### `packages/shared/src/plaid-map.ts` (new, pure, in `exports`)

- `toCents(amount: number): number`: `Math.round(amount * 100)`, never `-0`; `RangeError` if not a safe integer.
- `mapAccount(account, institution): Account | null`. `depository` with subtype `savings`, `cd`, `money market` or `hsa` is
  `savings`; other `depository` is `checking`; `credit` and `loan` map to themselves. Null (skipped) for any other type, for
  a currency other than USD, or for no balance. Balance: checking and savings use `current`, else `available`; credit and
  loan use minus `current`, so debt is negative. `creditLimitCents` is the limit on credit accounts, null if missing or
  negative. A blank name becomes `Account`. Never keep `mask`.
- `mapTransaction(t): Transaction | null`. Null if not USD. `amountCents` is minus Plaid's amount; `date` is
  `authorized_date`, else `date`; `description` is `name`; `merchant` is the trimmed `merchant_name`, or null if empty;
  `pendingTransactionId` is `pending_transaction_id`.
- `mapLiabilities(liabilities): Liability[]`. Credit: the `purchase_apr` percentage and `minimum_payment_amount`. Student:
  `interest_rate_percentage` and `minimum_payment_amount`. Mortgage: `interest_rate.percentage` and `next_monthly_payment`.
  All use `next_payment_due_date`. Missing or negative values are null; a null list is empty; the first entry per account wins.
- `moveCategory(detailed: string | null): Category | null`, from `personal_finance_category.detailed`:
  `LOAN_PAYMENTS_CREDIT_CARD_PAYMENT` is `card_payment`; any other `LOAN_PAYMENTS_*` is `loan_payment`;
  `TRANSFER_IN_` or `TRANSFER_OUT_` followed by `ACCOUNT_TRANSFER` or `SAVINGS` is `transfer`; everything else is null.

### `packages/server/src/bank-sync.ts` (new)

- `SYNC_STATE_FILE` (`sync-state.json` in the data set): an array, unique by `itemId`, of `{ itemId, cursor: string | null,
  syncedAt: ISO date-time | null, accountIds: string[], skippedAccounts: number }`.
- `fetchBank(client, item, cursor, signal)`: gets accounts, then every transaction page until `has_more` is false, then
  liabilities. Pages are combined in order, so each id ends as one upsert or one removal. On
  `TRANSACTIONS_SYNC_MUTATION_DURING_PAGINATION`, start again from the original cursor, at most 3 attempts.
  Liabilities errors `NO_LIABILITY_ACCOUNTS`, `PRODUCTS_NOT_SUPPORTED` and `ADDITIONAL_CONSENT_REQUIRED` mean none. Any
  other error rejects, and nothing is written. Also returns whether `transactions_update_status` is
  `HISTORICAL_UPDATE_COMPLETE`. An empty `next_cursor` is stored as null.
- `applyBankUpdate(dir, itemId, update, now): Promise<void>`, one `enqueue` task. Everything is read and computed before the
  first write. Write in this order, so that repeating an interrupted sync repairs it:
  1. **Labels.** For each upsert with a `pendingTransactionId`, copy that id's label to the new id if the new id has no
     label, or has an agent label while the pending one is the user's. If it still has none and `moveCategory` gives a
     category, store that with `setBy: "agent"`. Labels are never deleted.
  2. **Transactions.** Apply removals and upserts by id across all months, and write only months that changed. A changed date can move
     one to another month; no id may remain in two files. Ignore transactions on accounts that are neither mapped now nor
     in this bank's stored `accountIds`.
  3. **Accounts and liabilities.** Replace this bank's entries; other banks' stay. Drop liabilities of skipped accounts.
     Transactions of an account Plaid no longer returns are kept.
  4. **Sync state**, last. `accountIds` is the union of old and new.

### `packages/server/src/banks.ts` (new)

Types in `packages/shared/src/banks.ts` (no imports, in `exports`):

```ts
type ConnectedBank = { id: string; name: string; syncedAt: string | null; skippedAccounts: number; error: string | null };
type BankState = { status: "idle" | "connecting" | "syncing"; setup: string | null; linkUrl: string | null;
  banks: ConnectedBank[]; error: string | null };
```

`createBanks({ client: PlaidClient | null, setup: string | null, dir, configDir, now?, wait? }): Promise<Banks>`. `wait(ms, signal)` is
replaced in tests. A damaged items or sync-state file sets `setup` to its `DataFileError` message; that file is never overwritten.
`BankError` has status 409 or 502. While `setup` is set, `connect` and `sync` throw a 409 with that text.

- `state(): BankState`, a copy. It never contains an access token, link token or public token.
- `connect(): Promise<BankState>`: 409 `The app is already working on your banks. Wait until it finishes.` unless idle. It becomes
  `connecting` at once, creates the link, and resolves with `linkUrl`; if that fails, it returns to idle and throws a 502 with
  the message from the table. Then it checks `linkResult` every 2 seconds in the background, for at most 30 minutes.
  - `ended` or time up: idle, with error `The bank wasn't connected.` A failed check with code `UNREACHABLE` is retried.
  - `done` with an `institutionId` already stored: don't exchange; error `That bank is already connected.`
  - `done`: exchange, save the token, then sync that bank. Repeat every 5 seconds, at most 12 times, until its history is complete.
- `cancel(): BankState`: stops waiting for Plaid; does nothing in any other status.
- `sync({ refresh: boolean }): BankState`: 409 unless idle; returns at once as `syncing`, or stays idle with no banks. With
  `refresh`, it first calls `refresh` for each bank, ignoring failures, and waits 3 seconds. Banks sync one after another,
  and one bank's failure doesn't stop the rest. Success clears that bank's `error`.
- `close(): Promise<void>`: aborts requests and waits, lets a started write finish, and never rejects.

| Failure | Message |
|---|---|
| `UNREACHABLE` | `Couldn't reach Plaid. Try again.` |
| `INVALID_API_KEYS` | `Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app.` |
| `ITEM_LOGIN_REQUIRED` | `This bank needs a new sign-in, which the app can't do yet.` |
| any other `PlaidError` | `Plaid couldn't complete the request. Try again later.` |
| `DataFileError` | its message |
| anything else | `Couldn't save the bank's data.` |

### Routes and startup

`ApiOptions` gains `banks?: Banks`. Handle these like the chat routes: **dashboard** token only, same order of checks, limits,
headers and error forms. Each replies with `BankState`.

| Route | Body |
|---|---|
| `GET /api/banks` | none |
| `POST /api/banks/connect`, `/api/banks/cancel`, `/api/banks/sync` | `{}` (sync uses `refresh: true`) |

`main.ts`: in sandbox mode a `PlaidSetupError` doesn't stop the app; it becomes `setup`. After printing the address, call
`sync({ refresh: false })` without waiting. On a signal, `banks.close()` runs after `chat.close()`.

### Dashboard

- `useBanks(token, onLocked)` in `banks.ts`, modeled on `useChat`: loads once, then polls every 2 seconds only while the status
  isn't `idle`. 401 calls `onLocked`; a failed request shows the reply's text or `NOT_RUNNING`.
- `BanksSection.tsx`, only when `overview.dataSet` is `sandbox`, first on the page, also when there are no accounts. It keeps
  its state when the first accounts arrive.
  - Heading `Banks`; buttons `Connect a bank` and `Sync` (`Sync` only when a bank exists), `aria-disabled` while not idle.
  - `setup`, when set, replaces the buttons.
  - With `linkUrl`: a link `Continue to Plaid` (`target="_blank" rel="noopener noreferrer"`), the text
    `Finish in the Plaid tab, then come back here.` and a `Cancel` button.
  - Each bank: name, `Last synced <local date and time>` or `Not synced yet`, its error, and `<n> accounts of a kind the app
    doesn't support` when above 0 (singular for 1). `Syncing...` is a `role="status"`; errors are `role="alert"`.
- The sandbox note is `Showing Plaid sandbox data. These banks and transactions are made up.` The empty sandbox page says
  `No accounts yet` and `Connect a bank to see its accounts and transactions.` New data appears through live updates.

### Other changes

- MCP `NOTICE` starts `Test data: these accounts and transactions are made up.`, which is true of both sets.
- `.gitignore`: replace `.env` with `.env*` and `!.env.example`.
- README: getting sandbox keys, creating `.env` with mode 600, `FINAPP_DATA_SET=sandbox npm start`, the test login
  (`user_good` / `pass_good`), what is stored where, and starting over (stop the app, then delete both the `sandbox` folder
  and `plaid-items.sandbox.json`). `docs/architecture.md`: the routes, both files, Hosted Link, and labels for moves.

## Acceptance criteria

Tests use a fake Plaid server on 127.0.0.1 and temporary directories, never the network or the real home.

- **AC1** `npm ci && npm test` exits 0, with no new dependency. Existing tests change only where this spec changes behaviour.
- **AC2** `parseDataSet` and `readPlaidKeys` tests cover every case and exact message above.
- **AC3** Client tests check each request's path, headers and body, the link URL rule, bad ids, a timeout, a redirect, non-JSON
  and each `PlaidError` code. Marker keys, tokens and reply bodies appear in no error.
- **AC4** Mapping tests cover every rule above, including `toCents` of 0.29, 19.99, 1.1 and -0, and an overpaid card (positive balance).
- **AC5** Sync tests: several pages; add, change and remove; a date moving to another month; the mutation restart;
  no liabilities; skipped accounts; two banks that don't disturb each other.
- **AC6** A pending transaction's user label is on the posted one afterwards, and an existing user label is never replaced.
  Card payments and transfers don't count in money in or out after a sync.
- **AC7** A failure before the write leaves all files unchanged. For a write failure at each step, repeating the sync gives
  the same files as an uninterrupted one. Running the same sync twice changes only `syncedAt`.
- **AC8** `createBanks` tests cover every method, message, limit and status above, including cancel, close during each status, a
  duplicate bank, one failing bank of two, and calls while busy.
- **AC9** HTTP tests for the four routes: success, missing token, the **agent's** token (401), wrong Host or Origin, 405, bad
  input, 409, 413, 502, `no-store`, and 404 in sample mode.
- **AC10** Token and key markers appear in no `/api` reply, no program output and no file in the data directory. The items file has mode 0600.
- **AC11** Process tests: sandbox mode without keys starts, serves the `sandbox` set and shows the setup message; an invalid
  `FINAPP_DATA_SET` exits 1 with only its message; the default still serves sample data and ignores a `.env` in `HOME`.
- **AC12** Dashboard tests: both notes, the setup message, connect, link, cancel, sync, polling only while busy, bank errors, 401, and a
  bank named `<img src=x>` shown as text.
- **AC13** The Content-Security-Policy is unchanged, the "no zod" bundle test passes, and `git status` is clean after the tests.
- **AC14** README.md, `docs/architecture.md` and `.gitignore` are updated.

`build.md` must state whether the flow was tried against the real Plaid sandbox. That needs the user's keys, so it isn't a criterion.

## Test command

`npm test`

## Assumptions

- **Sample stays the default**, and sandbox is chosen with `FINAPP_DATA_SET`, so the sets never mix and no switcher is needed.
- **Hosted Link instead of Plaid's script in the page.** The script would need a looser Content-Security-Policy and would run
  beside the access token for all the finances. Hosted Link opens Plaid's own tab. If Plaid turns out not to offer it to
  sandbox accounts, stop and report that; don't loosen the policy.
- **`fetch` instead of the `plaid` package**: eight small calls don't justify a dependency.
- **730 days** is requested now, as the architecture says, although sandbox data may be shorter.
- **The Sync button also asks Plaid to refresh**, as the architecture says. Plaid does this in the background, so very new
  transactions may arrive only at the next sync.
- **Plaid's categories are used only for moves between accounts.** Without them, card payments would count as spending twice.
  They are stored as agent labels, so the agent, a rule or the user can replace them. All other labeling stays with the agent.
- **Purchases are dated when made** (`authorized_date`), following the architecture's card rule.
- **One login per bank**, because connecting again would duplicate its accounts. A sandbox bank that needs a new sign-in means
  starting over; the production job must add signing in again and disconnecting.
- **Access tokens are plain text in a user-only file**, as the architecture says.
- **This job handles credentials and contacts a new outside service**, so it may need the user's approval at merge.
