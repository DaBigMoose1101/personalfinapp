# 002: File storage, schemas and sample data

## Goal

After `npm run sample-data`, the user has a year of realistic, made-up finances in the data directory.
Later jobs (dashboard, MCP tools, planner) read it through one validated storage module, so they can be
built and tested without real bank data.

## Scope

**In:** schemas and types for accounts, liabilities, transactions, labels and rules; the data directory
setting; atomic reads and writes; a sample data generator and its command; README updates.

**Out:** API routes and dashboard changes; `npm start` behaviour; Plaid; label precedence and pending-label
carry-over logic; cash flow or any other money math beyond what the generator needs; encryption; schemas for
`sync-state`, `budgets`, `goals`, `recurring`, `metrics`, `charts` and `proposals` (see Assumptions).

## Approach

Follow job 001's conventions: ESM, `.ts` import extensions, tests beside the code, erasable syntax only.

### `packages/shared/src/schemas.ts`

Add `zod` (version 4) as a dependency of `@finapp/shared`. Change its `exports` to
`{ ".": "./src/index.ts", "./schemas": "./src/schemas.ts" }`. **`index.ts` must not import `schemas.ts` or
zod**: the web bundle doesn't need it, and `main.test.ts` runs a copy of the project without zod.

All objects are strict (unknown keys rejected). Every field is required; "or null" means nullable. Export
each schema (`accountSchema`) and its inferred type (`Account`). "Cents" is a safe integer; "date" is a real
calendar date `YYYY-MM-DD` (`2026-02-30` fails); ids are non-empty strings.

| Type | Fields |
|---|---|
| `Account` | `id`; `name` (non-empty); `institution` (non-empty); `type`: `checking`, `savings`, `credit` or `loan`; `balanceCents`; `creditLimitCents`: non-negative cents or null |
| `Liability` | `accountId`; `aprPercent`: number >= 0 or null (`22.99` means 22.99%); `minimumPaymentCents`: non-negative cents or null; `nextPaymentDueDate`: date or null |
| `Transaction` | `id`; `accountId`; `date`; `amountCents`; `description` (raw bank text, may be empty); `merchant`: non-empty string or null; `pending`: boolean; `pendingTransactionId`: id or null (the pending record this one replaced) |
| `Label` | `category`: `Category`; `setBy`: `user` or `agent` |

- `CATEGORIES` (const array) and `Category`: `income`, `housing`, `utilities`, `insurance`, `subscriptions`,
  `groceries`, `dining`, `transport`, `shopping`, `health`, `entertainment`, `travel`, `fees`, `interest`,
  `transfer`, `card_payment`, `loan_payment`, `other`.
- File schemas: `accountsSchema` (array, unique `id`), `liabilitiesSchema` (array, unique `accountId`),
  `labelsSchema` (record: transaction id to `Label`), `rulesSchema` (record: non-empty merchant to `Category`).
- **Signs:** outflow negative, inflow positive, on every account. A card purchase is negative on the card; a
  card payment is negative on checking and positive on the card. `balanceCents` follows the same rule, so
  money owed is negative and posted transactions add up to the change in balance. Put this in a comment.

### `packages/server/src/config.ts` (add)

- `resolveDataDir(value: string | undefined, home: string): string`. `undefined` or `""` returns
  `<home>/.local/share/personalfinapp`. An absolute path is returned normalized (`path.resolve`). Anything
  else, including `~/x`, throws `RangeError("FINAPP_DATA_DIR must be an absolute path")`.

### `packages/server/src/storage.ts`

- `type DataSet = "sample" | "sandbox" | "production"`.
- `dataSetDir(dataDir: string, set: DataSet): string` returns `<dataDir>/<set>`. The `dir` parameters below
  take this result.
- `class DataFileError extends Error`. Messages name the file relative to `dir` and never include file
  contents or values.
- `interface DataFile<T> { name: string; schema: z.ZodType<T>; empty: () => T }`, with constants
  `ACCOUNTS_FILE`, `LIABILITIES_FILE` (empty `[]`), `LABELS_FILE` and `RULES_FILE` (empty `{}`), named
  `accounts.json` and so on.
- `writeFileAtomic(path: string, text: string): Promise<void>`. Creates missing parent directories (mode
  0700), writes a uniquely named `.tmp` file in the same directory (mode 0600), flushes it to disk, then
  renames it over `path`. On failure, removes the temporary file and rejects with the original error; the
  old file is untouched.
- `readDataFile<T>(dir: string, file: DataFile<T>): Promise<T>`. Missing file: `file.empty()`. Bad JSON:
  `DataFileError("<name> is damaged: not valid JSON")`. Schema failure:
  `DataFileError("<name> is damaged: invalid value at <path>")`, using the first issue's path joined with
  `.` (`0.balanceCents`); if that path is empty, the message ends at `invalid value`. Other file system
  errors pass through unchanged. A damaged file is never treated as empty.
- `writeDataFile<T>(dir: string, file: DataFile<T>, value: T): Promise<void>`. Validates first; on failure
  rejects with `DataFileError("Refusing to write <name>: invalid value at <path>")` (same path rule) and
  writes nothing. Otherwise writes two-space-indented JSON with a final newline.
- `listTransactionMonths(dir: string): Promise<string[]>`. Months (`YYYY-MM`, 01 to 12) that have a
  `transactions/<month>.jsonl`, oldest first. Other names are ignored. Missing directory: `[]`.
- `readTransactions(dir: string, month: string): Promise<Transaction[]>`. Missing file: `[]`. Blank lines are
  skipped. A line that is bad JSON, fails the schema, has a date outside `month`, or repeats an earlier id
  rejects with `DataFileError("transactions/<month>.jsonl is damaged: line <n>")`, counting from 1 and
  including blank lines.
- `writeTransactions(dir: string, month: string, transactions: Transaction[]): Promise<void>`. Replaces the
  month's file: one JSON object per line, sorted by `date` then `id` (plain string comparison), each line
  ending in a newline. Does not change the input array. An empty array writes an empty file. An invalid
  item, a date outside `month`, or a repeated id rejects with
  `DataFileError("Refusing to write transactions/<month>.jsonl: invalid item <index>")` (index from 0, in
  input order) and writes nothing.
- Both month functions reject a malformed `month` (`2026-13`, `../x`) with
  `RangeError("Month must look like 2026-12")` before touching the disk.

### `packages/server/src/sample.ts`

- `interface SampleData { accounts: Account[]; liabilities: Liability[]; transactions: Transaction[]; labels: Record<string, Label> }`
- `localDate(now: Date): string`. The computer's local calendar date, not UTC.
- `createRandom(seed: number): () => number`. A small seeded generator (mulberry32) returning values in [0, 1).
- `generateSampleData(today: string): SampleData`. Pure: no clock, disk or `Math.random`; the same `today`
  always gives deeply equal output. An invalid date throws `RangeError("today must be a date like 2026-12-31")`.
  Covers the first day of the month 12 months before `today` through `today`, with nothing later. The builder
  may split it into helpers. Date arithmetic uses UTC, so daylight saving can't shift a day.
- `writeSampleData(dataDir: string, today: string): Promise<SampleData>`. Generates, deletes only
  `transactions/YYYY-MM.jsonl` files already in the `sample` set, then writes accounts, liabilities, labels,
  empty rules and one file per month. Touches nothing outside `sample` and no other file inside it. Resolves
  to the generated data.

**Accounts** (all names and merchants are invented, never real companies). A balance is the opening balance
plus all posted (not pending) transactions.

| id | Name | Type | Opening | Liability |
|---|---|---|---|---|
| `sample-checking` | Everyday Checking | checking | $4,000 | none |
| `sample-savings` | Rainy Day Savings | savings | $6,000 | none |
| `sample-card` | Rewards Card | credit, $10,000 limit | -$5,000 | 22.99%, $150 minimum, due on the 15th |
| `sample-student-loan` | Student Loan | loan | -$3,600 | 5.5%, $110 minimum, due on the 12th |
| `sample-auto-loan` | Auto Loan | loan | -$17,000 | all three fields null (use 6.9% internally) |

Due dates are the first such day strictly after `today`. `creditLimitCents` is null except on the card.

**Events.** Ranges are inclusive and drawn from the seeded generator, in cents.

| Account | Event | Category |
|---|---|---|
| checking | Payroll $2,350, every 14 days counted from Friday 2025-01-03 (in both directions) | `income` |
| checking | Tax refund $812, April 10 | `income` |
| checking | Rent $1,650 on the 1st | `housing` |
| checking | Electricity $85-160 on the 8th; water $40 on the 10th; internet $65 on the 14th; phone $45 on the 18th | `utilities` |
| checking | Car insurance $128 on the 9th | `insurance` |
| checking | Groceries $90-145 every Saturday | `groceries` |
| checking to savings | $400 on the 16th | `transfer` |
| checking to card | $1,400 on the 15th | `card_payment` |
| checking to loans | Auto $325 on the 5th; student $110 on the 12th | `loan_payment` |
| card | Groceries $60-110 every Wednesday | `groceries` |
| card | Dining $12-45 every Tuesday, Friday and Sunday, plus one on `today` whatever the weekday | `dining` |
| card | Fuel $32-52 every Monday | `transport` |
| card | Streaming $15.99 on the 3rd, music $10.99 on the 11th, gym $35 on the 2nd | `subscriptions` |
| card | Shopping $25-120 on the 6th, 17th and 24th; one $38.50 refund (positive) 45 days before `today` | `shopping` |
| card | Pharmacy $12-48 on the 13th | `health` |
| card | Entertainment $20-50 on the 7th and 21st | `entertainment` |
| card and both loans | Interest: amount owed just before it x APR / 12, rounded to a cent. Card on the 20th; loans on their payment day, before the payment | `interest` |
| savings | Interest at 4% / 12 of the balance, on the 28th | `income` |

- "To" events create two transactions with the same date and opposite amounts, one on each account, both with
  the category shown.
- Card purchases dated `today` or the day before are pending. Everything else is posted, including
  interest, payments and the refund. `pendingTransactionId` is null throughout.
- Final order is by date; ids are then `sample-txn-0001` upward. Descriptions look like bank text
  (`POS PURCHASE CORNER MARKET 0412`); `merchant` is the clean name, or null for transfers, payments and interest.
- Every transaction gets a label with `setBy: "agent"`, except pending and `shopping` ones, which stay
  unlabeled so later labeling work has something to do.

### `packages/server/src/sample-data.ts`

- `main(): Promise<void>`, run by the root script `"sample-data": "node packages/server/src/sample-data.ts"`.
  Uses `resolveDataDir(process.env.FINAPP_DATA_DIR, homedir())` and `localDate(new Date())`, then prints
  `Wrote <n> sample transactions to <dir>`, where `<dir>` is the `sample` directory. On failure, prints only
  the error's message to stderr and sets exit code 1.

### `README.md`, `Development` section

Add `npm run sample-data` (it resets the sample set), the default data directory and `FINAPP_DATA_DIR`, and
update the `packages/shared` row.

## Acceptance criteria

- **AC1** `npm ci && npm test` exits 0, and the existing tests pass without changes.
- **AC2** Each schema accepts a valid example and rejects fractional cents, impossible dates, unknown keys,
  missing fields, unknown categories, and duplicate account ids or liability `accountId`s.
- **AC3** `resolveDataDir`, `dataSetDir` and `localDate` pass tests for every case above, including a
  `localDate` time whose UTC date differs (run with a fixed `TZ`).
- **AC4** All four data files and transactions survive a write then read unchanged (transactions in sorted
  order). Missing files read as empty.
- **AC5** Bad JSON, schema failures, wrong-month lines and repeated ids give the exact messages above, and a
  marker string planted in the bad file never appears in the message.
- **AC6** A rejected write leaves the previous file byte-for-byte the same. A failed rename (for example, the
  target is a directory) leaves no `.tmp` file.
- **AC7** New files have mode 0600 and new directories 0700.
- **AC8** Malformed months are rejected, and nothing is read or written outside `transactions/`.
- **AC9** For `today` of `2026-12-22`, `2026-03-01` and `2024-02-29`, sample data: is identical across two
  calls; passes all schemas; has unique ids; has only known `accountId`s and label keys; and has no date
  outside the stated range.
- **AC10** For those dates it includes payroll, every bill in the table, card payments, savings transfers,
  payments and interest on both loans, card interest, and at least one pending purchase. Each `transfer`,
  `card_payment` and `loan_payment` has exactly one opposite entry on another account on the same date.
- **AC11** For those dates each balance equals its opening balance plus posted transactions. At the end of
  every day, checking and savings are at or above 0, and the card is between -$10,000 and 0.
- **AC12** At `today` = `2026-12-22` the card has the highest known APR and the student loan the smallest
  balance owed, so the two payoff strategies will differ.
- **AC13** With `FINAPP_DATA_DIR` set to a temporary directory, `npm run sample-data` exits 0, prints the
  message, and creates the files. Running it again with an old month file, a `production` folder and an
  unrelated file in `sample` present removes only the old month file. `FINAPP_DATA_DIR=data` exits 1 with
  only the stated message on stderr (check by running the script with `node`, since npm adds its own output).
- **AC14** README.md is updated. Tests use only temporary directories, never the default data directory, and
  `git status` is clean afterwards.

## Test command

`npm test`

## Assumptions

- **Deferred schemas.** The architecture names the other files but not their contents. Each depends on a
  later backlog item (Plaid cursors, metric operations, chart specs), so that job defines it. A single-file
  one needs only a schema and a `DataFile` constant.
- **Zod** rather than hand-written checks: less code, and types come from the schemas.
- Money owed is stored as a negative balance. The architecture sets signs only for transactions; one rule
  for both keeps sums simple. The Plaid job converts at the boundary.
- `Account` has no account number, not even the last four digits. Nothing needs it yet.
- Categories are a fixed starter list; the labeling job may change it. `loan_payment` is separate from
  `transfer` so the cash flow job can decide how to count it.
- Sample data is written only by its own command, never by `npm start`. The dashboard job decides how to
  load it. Regenerating discards sample labels and rules.
- Sample dates follow the current day so the dashboard looks current; the numbers can change from day to day.
- Both sides of a transfer share a date. Real banks can differ by a day or more.
- The auto loan has unknown terms on purpose: the planner must ask for what a lender doesn't supply.
- Only one process writes the data directory, so there is no file locking. The first job that reads, changes
  and rewrites a file must queue those updates.
- File modes assume Linux or macOS. Files carry no schema version, because only sample data exists so far.
