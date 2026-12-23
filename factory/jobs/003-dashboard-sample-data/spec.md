# 003: Dashboard with sample data

## Goal

After `npm run sample-data` and `npm start`, the user opens the printed link and sees their accounts, a
transaction list they can search, and money in and out per month. This is the first screen that shows
finances, and the base for labeling, charts and planning.

## Scope

**In:** one read-only API route; the per-launch token (required by `docs/architecture.md` now that the server
exposes data); shared cash flow math; the dashboard page; README updates.

**Out:** writing data or changing labels; `npm start` creating sample data; choosing a data set (always
`sample`); liabilities; charts; net worth; spending by category; filters other than the search box; sorting
controls; live updates; opening the browser automatically; MCP; new dependencies.

## Approach

Follow existing conventions: ESM, `.ts` import extensions, tests beside the code, erasable syntax only. The web
bundle must not include zod: outside `packages/server`, import from `@finapp/shared/schemas` with `import type`
only. `packages/shared/src/index.ts` stays unchanged.

### `packages/shared` (add `./money`, `./cash-flow` and `./overview` to `exports`)

- `money.ts`: `formatCents(cents: number): string`. `123456` gives `$1,234.56`, `-5` gives `-$0.05`, `0` and
  `-0` give `$0.00`. Uses integer arithmetic for dollars and cents. Not a safe integer: throws
  `RangeError("cents must be a whole number")`.
- `cash-flow.ts`:
  - `interface MonthlyCashFlow { month: string; inCents: number; outCents: number; netCents: number }`
  - `monthlyCashFlow(accounts: Account[], transactions: Transaction[], labels: Record<string, Label>): MonthlyCashFlow[]`.
    Pure; does not change its inputs. Rules, per transaction:
    1. Labeled `transfer`, `card_payment` or `loan_payment`: ignored.
    2. Negative amount: its absolute value is added to `outCents`.
    3. Positive amount on a `credit` or `loan` account (a refund): subtracted from `outCents`.
    4. Any other positive amount, including on an unknown account: added to `inCents`.

    Pending and unlabeled transactions count. `netCents = inCents - outCents`; `outCents` can be negative.
    Look labels up with `Object.hasOwn`. Returns every calendar month from the earliest to the latest
    transaction date (ignored ones included), newest first, with zeros for months without activity. No
    transactions: `[]`. Never returns `-0`.
- `overview.ts` (types only):
  `OverviewTransaction = Transaction & { category: Category | null }` and
  `Overview { accounts: Account[]; transactions: OverviewTransaction[]; cashFlow: MonthlyCashFlow[] }`.

### `packages/server`

- `overview.ts`: `readOverview(dir: string): Promise<Overview>`. `dir` is a data set directory. Reads accounts,
  labels and every transaction month through `storage.ts`. Accounts keep file order. Transactions are sorted by
  `date` then `id`, both descending (plain string comparison); `category` comes from the label, or null.
  Missing files give empty arrays. Storage errors pass through unchanged.
- `guard.ts`: `isAllowedToken(authorization: string | undefined, token: string): boolean`. True only for exactly
  `Bearer <token>`. Compares SHA-256 digests with `timingSafeEqual`. False if `token` is empty.
- `server.ts`: `handleRequest` and `startServer` options gain `api?: { token: string; dir: string }`. After the
  existing Host, Origin and method checks, a path (query removed) equal to `/api` or starting with `/api/` is
  never looked up as a file:

  | Case, in order | Reply |
  |---|---|
  | `api` not given | 404 `Not found` |
  | Token missing or wrong, for any `/api` path | 401 `Unauthorized` |
  | Path is not `/api/overview` | 404 `Not found` |
  | `readOverview` rejects with `DataFileError` | 500, body is that error's message |
  | Any other failure | 500 `Internal error` |
  | Success | 200, `application/json; charset=utf-8`, the `Overview` |

  Errors are `text/plain` as today. Every `/api` reply has the existing security headers, but with
  `Cache-Control: no-store`. Data is read on each request. Static file behaviour does not change.
- `main.ts`: also reads `resolveDataDir(process.env.FINAPP_DATA_DIR, homedir())`, uses its `sample` set, and makes
  a token with `randomBytes(32).toString("hex")`. Prints
  `Personal Finance is running at http://127.0.0.1:<port>/#token=<token>`. `RunningServer.url` stays without the
  token. Startup neither reads nor creates the data directory.
- `main.test.ts` runs a copy of the project without zod. Make zod available in that copy, set
  `FINAPP_DATA_DIR` to a temporary directory, and update the expected startup line.

### `packages/web/src`

- `session.ts`: `takeToken(location: Location, history: History, storage: Storage): string | null`. If the hash
  is exactly `#token=` plus 64 lowercase hex characters, stores the token under `finapp-token`, removes the hash
  with `history.replaceState` (path and query kept) and returns it. Otherwise returns the stored token or null.
- `format.ts`: `formatDay("2026-12-22")` gives `Dec 22, 2026`; `formatMonth("2026-12")` gives `December 2026`
  (both `en-US`, computed in UTC); `categoryLabel(category: Category | null)` gives `Card payment` for
  `card_payment` and `Unlabeled` for null; `formatBalance(account: Account)` gives `$3,000.00 owed` for a negative
  balance on a credit or loan account, otherwise `formatCents(balanceCents)`.
- `search.ts`: `searchTransactions(transactions: OverviewTransaction[], accounts: Account[], query: string): OverviewTransaction[]`.
  Splits the query on whitespace; every word must appear, ignoring case, somewhere in: merchant, description,
  account name, category label, `YYYY-MM-DD` date, `formatDay` date, `formatCents` amount, or the amount without
  `$` and commas (`-1650.00`). Words are plain text, never patterns. Blank query: everything. Order is kept.
- `main.tsx`: calls `takeToken` before rendering `<App token={token} />`, and again on `hashchange`, so a new link
  pasted into an open tab works. Use the token as the `key`.
- `App.tsx`: `App({ token }: { token: string | null })`. Keeps the header and its `<h1>`. Fetches `/api/overview`
  with `Authorization: Bearer <token>`, and cancels the request on unmount. States:

  | State | Shows |
  |---|---|
  | No token, or 401 | `<h2>` "Open the link from your terminal", text "Run npm start, then open the full address it prints." No request is made without a token |
  | Loading | "Loading your finances..." with `role="status"` |
  | Other non-200 | `role="alert"`: "Couldn't load your finances", the reply text, and a "Try again" button |
  | Network failure | The same, with "The app isn't running. Start it with npm start." |
  | No accounts and no transactions | `<h2>` "No accounts yet", text "Run npm run sample-data in the project folder, then reload this page." |
  | Loaded | The note "Showing sample data. These accounts and transactions are made up.", then the three sections |

  Sections, each with an `<h2>`; split them into components as useful:
  1. **Accounts:** name, institution, type (`Checking`, `Savings`, `Credit card`, `Loan`) and `formatBalance`.
  2. **Money in and out:** a table of month, in, out and net from `cashFlow`. The computer's current month is
     marked "so far". Note: "Moves between your own accounts, including card and loan payments, aren't
     counted. Interest is."
  3. **Transactions:** a search input labeled "Search transactions", which filters as the user types; a
     `role="status"` count ("702 transactions", or "12 of 702 transactions" while searching); and a table of date,
     description (merchant, else bank text, else "No description"), category, account (or "Unknown account") and
     amount. Pending rows say "Pending" in text. Shows 50 rows, and "Show more" adds 50; changing the query goes
     back to 50. No matches: "No transactions match your search."
- `styles.css`: extend the existing variables, light and dark. Amounts are right-aligned with tabular figures, and
  never told apart by color alone. At 320px wide the page itself doesn't scroll sideways; a wide table scrolls
  inside its own container. No inline styles or `dangerouslySetInnerHTML`.

### `README.md`, `Development` section

Say to run `npm run sample-data` first and open the full link `npm start` prints; that the link changes at each
launch and gives access to the data, so it shouldn't be shared; and that the dashboard shows only the sample set.
Update the package table.

## Acceptance criteria

- **AC1** `npm ci && npm test` exits 0. Of the existing tests, only `App.test.tsx` and `main.test.ts` change.
- **AC2** `formatCents` passes the cases above, plus `Number.MAX_SAFE_INTEGER`, `1.5` and `NaN`.
- **AC3** `monthlyCashFlow` tests cover each rule, an empty month between active ones, a year boundary, a month
  with only ignored transactions, a refund larger than spending, an id of `constructor` with no label, and no input.
- **AC4** For `generateSampleData("2026-12-22")` there are 13 months, `2026-12` to `2025-12`, and each month's
  `netCents` equals the sum of all that month's transaction amounts (transfers cancel out).
- **AC5** `readOverview` tests cover order, categories, null categories, a missing directory (three empty arrays)
  and a damaged file (rejects with `DataFileError`).
- **AC6** Tests cover every row of the API table, including a token that is empty, wrong, a prefix, or lacks
  `Bearer`, and a token in the query string (401). A wrong Host or Origin still gives 403 and POST gives 405, even
  with a valid token. HEAD returns no body. Every `/api` reply after those checks has `no-store` and no CORS headers.
- **AC7** A marker string planted in a damaged data file never appears in the reply.
- **AC8** `main.ts` prints the link with a 64-character token that works on `/api/overview`; two launches give
  different tokens. `FINAPP_DATA_DIR=data` exits 1 with only `FINAPP_DATA_DIR must be an absolute path` on stderr.
- **AC9** `takeToken` tests cover a valid hash (stored and removed from the address), a malformed hash, and a
  stored token with no hash.
- **AC10** `searchTransactions` tests cover each searched field, letter case, several words, a blank query, `.*`
  as plain text, null merchant and category, and an unknown account.
- **AC11** `App` tests cover every state in the table, "Try again" succeeding, and the request's header.
- **AC12** With more than 50 transactions, `App` tests cover the first 50 rows, "Show more", searching, the count,
  the return to 50 rows, no matches, a pending row, and a description containing `<img src=x>` shown as text.
- **AC13** The built JavaScript contains no zod code (check in `build.test.ts` or by a command), and the existing
  build test passes.
- **AC14** README.md is updated. Tests use only temporary data directories, and `git status` is clean afterwards.

## Test command

`npm test`

## Assumptions

- **Token in the link.** Setting a cookie on the page would hand access to any local program that requests `/`. The
  part after `#` is never sent to the server. The cost is that the bare address shows instructions instead of data.
  The token is printed in the terminal on purpose; it stops working when the server stops.
- The token has full dashboard rights, which today means reading. The MCP job adds the agent's separate token.
- **Sample set only.** The Plaid job adds choosing a data set. `npm start` never writes sample data; the empty
  page says how to create it.
- **Loan payments are moves between the user's own accounts**, following the architecture's transfer rule, so only
  loan interest counts as money out. The page says so.
- Refunds on a card reduce money out rather than counting as income.
- Unlabeled transfers can't be recognized. Both sides then count: against each other for card and loan payments,
  but as both in and out between checking and savings. The labeling and Plaid jobs should prevent this.
- Pending transactions count on their date. The sync job must remove a pending record when its posted one arrives.
- One request returns everything and the browser does the searching. A few thousand transactions is small enough;
  the MCP job adds paged reads.
- "Monthly money in and out" is a table. Drawn charts come with the chart job.
