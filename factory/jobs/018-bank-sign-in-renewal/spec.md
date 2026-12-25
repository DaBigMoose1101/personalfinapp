# 018: Bank sign-in renewal

## Goal

When a bank's login expires, the user sees which bank needs it, signs in again on Plaid's page, and syncing resumes with the same accounts, labels
and history. Today they must delete everything and start over. The agent can report the status and hand over the sign-in link, nothing more.

## Scope

**In:** detecting the need at each sync; the status and a "Sign in again" button in Banks; two MCP tools; docs.

**Out:** production; disconnecting a bank; a second login at one bank; adding accounts during a renewal; webhooks, warnings before a login expires and
scheduled checks; an agent tool to connect, cancel or sync; new dependencies.

## Approach

Repo conventions apply. **Builder, check first:** the Plaid details below are from memory. Confirm in Plaid's docs that Hosted Link supports update mode, what
`/link/token/get` returns for it, and `/item/get`'s `item.error`; use the real shape where it differs and record it in `build.md` (also if the docs can't be reached).

### `packages/server/src/plaid-client.ts`: two methods on `PlaidClient`

- `createSignInLink(accessToken, signal): Promise<{ linkToken: string; url: string }>`: `/link/token/create` in update mode, with exactly `client_name`, `language`,
  `country_codes` and `user` as in `createLink`, plus `access_token` and `hosted_link: {}`. No `products`, `required_if_supported_products` or `transactions`. Same reply schema and `isPlaidUrl` rule as `createLink`.
- `needsSignIn(accessToken, signal): Promise<boolean>`: `/item/get` with `{ access_token }`. True if `item.error?.error_code` is `ITEM_LOGIN_REQUIRED`, or if the call itself fails with
  that code. Null, missing or any other `item.error` is false. Other failures reject as `PlaidError`.

`fakeClient()` gains both, with defaults `{ linkToken: "link-MARK-2", url: "https://secure.plaid.com/hl/again" }` and `false`.

### `packages/shared/src/banks.ts`

`ConnectedBank` gains `needsSignIn: boolean`. `BankState` gains `signInBankId: string | null`: the bank a renewal is under way for, only while `connecting`; null when connecting a new bank.

### `packages/server/src/banks.ts`

- **Detection, in `syncOne`:** first `client.needsSignIn(...)`; true counts as `PlaidError("ITEM_LOGIN_REQUIRED")`, without fetching. That code, from here or any later call of the sync, marks the bank as needing
  a sign-in and clears its `error`. A successful sync clears both. Any other failure sets `error` as now and leaves the mark unchanged. The mark is kept in memory only.
- `bankErrorMessage` for `ITEM_LOGIN_REQUIRED` becomes `This bank needs a new sign-in.`
- `BankError.status` also allows 404. **`signIn(bankId: string): Promise<BankState>`**, checks in order:
  1. `setup` set: 409 with it. Closed: 409 `BUSY_MESSAGE`.
  2. A renewal for this bank is waiting with a `linkUrl`: resolve with `state()`; make no new link.
  3. Not idle: 409 `BUSY_MESSAGE`.
  4. Unknown id: 404 `That bank isn't connected.` Bank not marked: 409 `That bank doesn't need a new sign-in.`
  5. Otherwise like `connect()` (`connecting` before the first await, 502 on failure, cancel and close handling), with `signInBankId` set and `createSignInLink`.
- **Waiting** follows `watchLink` (every 2 seconds, `UNREACHABLE` retried, 30 minutes), but `done` and `ended` are treated alike: never exchange a public token, never compare institutions, never write the items file. Become
  `syncing` with `linkUrl` and `signInBankId` null, then `syncOne` that bank from its stored cursor. If it is still marked, end idle with the error `The sign-in wasn't finished. Try again.`; else end idle with error null. Time up gives that
  same error; another failed check gives `bankErrorMessage`.
- Every way out of `connecting` clears `signInBankId`. After `cancel()` the bank stays marked; the next sync clears the mark if the user had finished.

### Routes: `bank-api.ts`, `server.ts`

`signInInput = z.strictObject({ bankId })` in `agent-inputs.ts`, where `bankId` matches `/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/` and is described as coming from `get_bank_connections`.

| Route | Token | 200 reply |
|---|---|---|
| `POST /api/banks/sign-in` `{ bankId }` | dashboard | `BankState`; errors as the other bank routes, plus 404 |
| `GET /api/agent/bank-connections` | agent | `{ available, status, setup, banks: [{ id, needsSignIn, lastSyncedAt, problem, untrusted: { name } }] }` |
| `POST /api/agent/bank-sign-in` `{ bankId }` | agent | `{ link, untrusted: { name } }` |

- Same order of checks, 256 KiB limit, `no-store` and error forms as now. Each side's token is refused (401) on the other's routes. Bad input is 400 `Invalid input` without echo; so is any query on the GET.
- Names go through `cleanBankText`. `problem` is the bank's `error`. The GET makes no Plaid call and never includes a link.
- In sample mode the agent's GET replies `{ available: false, status: "idle", setup: null, banks: [] }` and its POST 400 `Bank connections aren't available: the app is showing the sample data.` The dashboard route stays 404.
- On the agent's POST, every `BankError` becomes 400 with its message, because `app-client.ts` passes on only 400 and 500 texts. If the resolved state has no `linkUrl` or another `signInBankId`: 400 `The sign-in was cancelled.`
- After a successful agent POST, `await enqueue(async () => {})` raises the revision, so an open dashboard notices.

### Tools: `agent-tools.ts`, `packages/mcp/src/server.ts`, `agent/AGENTS.md`

Twenty-two tools. Chat phrases: `Checked your bank connections`, `Asked for a bank sign-in link`.

- `get_bank_connections` (`z.strictObject({})`, read-only, `fetchReport` name `bank-connections`). Description: status as of the last sync, not a live check; `needsSignIn` means the bank's data won't update until the user signs in again; when `available` is false there are no connections to check.
- `request_bank_sign_in` (`signInInput`, `CHANGES`, `sendChange` name `bank-sign-in`). Description: only when the user wants it and `needsSignIn` is true; give the user the link exactly as returned, or point to "Continue to Plaid" under "Banks"; the user signs in on
  Plaid's page; it doesn't mean the bank is signed in, so check with `get_bank_connections` afterwards.
- `AGENTS.md`: `Never ask for or accept bank usernames, passwords or codes. The user signs in on Plaid's page.`

### Dashboard: `BanksSection.tsx`, `banks.ts`, `App.tsx`

- A marked bank's row shows, before any error, `<p role="alert" className="banks-error">` with `Needs a new sign-in. Its data won't update until you sign in again.` and, unless `setup` is set, a button `Sign in again` with
  `aria-label` `Sign in again to <name>`. It is `aria-disabled` and does nothing unless idle.
- While `signInBankId` is set, the link block starts with `Sign in to <name> on Plaid's page.`; the link, text and Cancel stay as they are.
- `useBanks` gains `signIn(bankId)`, guarded like `connect`. `requestBanks` gains an optional last parameter, the POST body, defaulting to `"{}"`.
- `BanksSection` and `useBanks` take an optional `revision?: number` (from the overview). When it changes after the first render, load `/api/banks` once, unless an action's POST is in flight (its reply brings the state, and its error must not be lost).

### Docs

README: signing in again, removed from "Not yet possible"; the agent's part; that the link goes to the AI provider; twenty-two tools, thirteen that read and nine that act. `docs/architecture.md`: routes, renewal and detection, tool names and count, and the agent token's
right to request a sign-in link only for a bank already marked, never to connect one. Update tool counts in comments and tests.

## Acceptance criteria

- **AC1** `npm test` exits 0 with no new dependency. Existing tests change only for the new fields, message, tool count and the reload on a new revision.
- **AC2** Client tests check both requests' exact paths and bodies, the link URL rule, and `needsSignIn` for a null, missing, matching and other `item.error`, a call failing with the code, and another failure.
- **AC3** `createBanks` tests: detection from the check and from a later sync call; other banks still sync; the mark survives an `UNREACHABLE` sync and is cleared by a good one.
- **AC4** Renewal tests: `done` and `ended` each sync from the stored cursor when the bank is healthy, with `exchange` never called and the items file byte-identical; still marked; time up; retry when unreachable; failed link (502); cancel; close.
- **AC5** Every `signIn` refusal above gives its exact status and message. A second call while waiting returns the same link and creates none; one while the link is being made is 409.
- **AC6** HTTP tests for the three routes: success, missing token, the other side's token, wrong Host or Origin, 405, 413, bad input, `no-store`, sample mode, and each error mapping, including a sign-in cancelled while its link is made.
- **AC7** Marker keys, access tokens, link tokens and public tokens appear in no reply, tool result, output or file in the data directory. The link URL appears only in the dashboard's `BankState` and the agent's POST reply.
- **AC8** An SDK client lists exactly twenty-two tools with the hints above, and both new tools work against a running server, errors included. `agent-restrictions.test.ts` expects the twenty-two.
- **AC9** Dashboard tests: status and button only on a marked bank; the request body; disabled while busy; hidden with `setup`; named link block; cancel; a hostile bank name as text; a revision change reloads once and shows a renewal the agent started; an action's error survives a revision change.
- **AC10** A successful agent request raises the revision; a refused one doesn't.
- **AC11** The Content-Security-Policy is unchanged, the "no zod" bundle test passes, and tests use only temporary directories and a fake Plaid.
- **AC12** README.md, `docs/architecture.md` and `agent/AGENTS.md` are updated as above.

`build.md` must say whether a renewal was tried against the real Plaid sandbox (`/sandbox/item/reset_login` forces one). That needs the user's keys, so it isn't a criterion.

## Test command

`npm test`

## Assumptions

- **Only `ITEM_LOGIN_REQUIRED` means a new sign-in.** Plaid's early warnings arrive as webhooks, which a local app can't receive.
- **Status is as of the last sync** (launch or the Sync button), so asking for it makes no Plaid call. After a restart the launch sync finds it again, so nothing is stored.
- **`/item/get` is asked before each bank's sync**, in case Plaid serves stored data for a bank whose login has expired. It costs one extra request per bank.
- **The result of Plaid's page isn't trusted; the next sync decides.** Update mode keeps the same access token, so nothing is exchanged or saved.
- **The agent receives the link itself**, since "request a sign-in link" means it can hand it over, also in a terminal. It is a temporary Plaid page address, not a key or token, but the AI provider sees it. The dashboard shows the same link.
- **The agent may request a link without approval**, only for a bank already marked. Nothing changes unless the user logs in, and the user can cancel.
- **Plaid's item id is the bank's id for the agent**, as it already is for the dashboard. It is useless without the keys and token.
- **A sign-in on Plaid's page as a different user of the same bank isn't detected by the app.**
- **New transactions may arrive at the next sync**, because Plaid fetches them in the background after a renewal.
