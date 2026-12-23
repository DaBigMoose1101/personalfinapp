# 005: Expense labeling

## Goal

The agent can label transactions and suggest merchant rules ("always label Brightfield Outfitters as shopping").
The user corrects any label, approves or rejects suggested rules, and sees spending by category for each month.
Good labels are the base for budgets, cost cutting and charts.

## Scope

**In:** two MCP tools; rule proposals with approve and reject; approved rules applied to all matching transactions,
now and later; removing a rule; changing a category in the dashboard; a "Spending by category" section; docs.

**Out:** the general proposals feature (budgets, goals, editing a suggestion); rules written by hand; agent tools
that list or remove rules; custom categories; clearing a label back to unlabeled; bulk edits; splitting a
transaction; carrying labels from pending to posted (sync job); live updates when the agent changes something.

## Approach

Keep the conventions: ESM, `.ts` import extensions, tests beside the code, no new dependencies, no zod in the web
bundle, no inline styles. Build records from outside text with `Object.fromEntries` and look them up with
`Object.hasOwn`.

### Which category wins

The user's own label, then an approved rule, then the agent's label, then none. A rule beats the agent's label
because the user approved it. Rules are applied when data is read and never written into `labels.json`, so removing
a rule brings back what was there before. A rule's key is the merchant after `cleanBankText`, the same text the agent
sees; it matches the whole text exactly, including letter case. A transaction without a merchant matches no rule.

### `packages/shared/src` (add new files to `exports`)

- **`categories.ts`** (no zod): `CATEGORIES`, moved from `schemas.ts`, which re-exports it.
- **`schemas.ts`**: `ruleProposalSchema = z.strictObject({ kind: z.literal("rule"), merchant: z.string().min(1), category: categorySchema })`;
  type `RuleProposal`.
- **`agent-inputs.ts`**: strict objects. `transactionId` is a string of 1 to 200 characters, `merchant` 1 to 240;
  neither may be `"__proto__"`.
  - `labelTransactionsInput`: `{ labels: { transactionId, category }[] }`, 1 to 100 items. A repeated
    `transactionId` is an error with path `labels`.
  - `proposeRuleInput`: `{ merchant, category }`
  - `setLabelInput`: `{ transactionId, category }`
  - `proposalIdInput`: `{ id }`, a UUID
  - `removeRuleInput`: `{ merchant }`
- **`labels.ts`** (new, pure, types only from `schemas.ts`):
  - `cleanMerchant(merchant: string | null): string | null`, moved from `reports.ts`.
  - `type LabelSources = { transactions: Transaction[]; labels: Record<string, Label>; rules: Record<string, Category> }`
  - `effectiveLabels(sources: LabelSources): Record<string, Label>`: the winning label of each transaction, by the
    order above. A rule gives `{ category, setBy: "user" }`. Unlabeled transactions, and stored labels whose
    transaction doesn't exist, are left out.
  - `ruleEffect(sources: LabelSources, merchant: string, category: Category): { matching: number; changing: number }`.
    `matching` counts transactions whose cleaned merchant equals `merchant`. `changing` counts transactions whose
    effective category would differ if `rules[merchant]` were `category`.
- **`reports.ts`**: `spendingByMonth(data: DataSet): MonthlySpending[]`, where
  `MonthlySpending = { month: string; total: string; groups: Group[] }`. One item per month of `monthlyCashFlow`, in
  that order (newest first, empty months included). `total` is `totals.out` and `groups` is `goesTo.groups` of
  `moneyFlowReport(data, { from: month + "-01", to: month + "-31", groupBy: "category", limit: 100 })`. So the
  dashboard and the agent always show the same numbers.
- **`overview.ts`**: `Overview` gains
  - `spending: MonthlySpending[]`
  - `rules: { merchant: string; category: Category; matching: number }[]`
  - `ruleProposals: { id: string; merchant: string; category: Category; matching: number; changing: number }[]`

  Both lists are sorted by merchant (plain `<`).

### `packages/server/src`

- **`storage.ts`**: proposals live in `<set>/proposals/<uuid>.json`; the file name is the id.
  - `listRuleProposals(dir): Promise<{ id: string; proposal: RuleProposal }[]>`, sorted by id. Ignores names that
    aren't `<lowercase uuid>.json`, and directories. A missing directory gives `[]`. A damaged file rejects with
    `DataFileError`, like other files. A file that disappears after the listing is skipped.
  - `writeRuleProposal(dir, id, proposal): Promise<void>` and `deleteRuleProposal(dir, id): Promise<void>` (a missing
    file is fine). Both throw `RangeError("Bad proposal id")` before touching the disk if `id` isn't a lowercase UUID.
- **`overview.ts`**: `readLabelSources(dir): Promise<LabelSources & { accounts: Account[] }>` reads the raw files,
  including `RULES_FILE`. `readDataSet` keeps its signature but returns effective labels, so every report follows the
  rules without changes. `readOverview` fills in the new fields.
- **`labeling.ts`** (new): every read-then-write runs through one in-process queue, so parallel requests never lose a
  change; one failure doesn't block the next. Expected failures throw `ChangeError extends Error`, with
  `status: 400 | 404`. When it throws, nothing has been written.
  - `labelTransactions(dir, input): Promise<{ labeled: number; keptUserChoice: string[]; unknownIds: string[] }>`.
    Lists are in input order. An id with no transaction goes to `unknownIds`; one whose effective label has
    `setBy: "user"` (own label or rule) goes to `keptUserChoice`; the rest are stored with `setBy: "agent"` and
    counted, even if unchanged. Writes `labels.json` once, or not at all if `labeled` is 0.
  - `proposeRule(dir, input): Promise<{ status: "waiting for the user's approval"; proposalId: string; matchingTransactions: number; changingTransactions: number }>`.
    No match: 400 `No transaction has that merchant. Copy it exactly from list_transactions.` The same rule already
    exists: 400 `That rule already exists.` An identical waiting proposal is returned as it is. A waiting proposal
    for that merchant with another category is replaced: write the new one under a new `randomUUID()`, then delete
    the old, so the user can't approve something other than what the page showed.
  - `setUserLabel(dir, input): Promise<void>` stores `setBy: "user"`. Unknown id: 404 `That transaction no longer exists.`
  - `approveRule(dir, id): Promise<void>` writes `rules.json` (replacing that merchant's rule), then deletes the
    proposal. `rejectRule(dir, id): Promise<void>` deletes it. Unknown id, for both: 404 `That suggestion is no longer waiting.`
  - `removeRule(dir, merchant): Promise<void>`. Unknown: 404 `That rule no longer exists.`
- **`server.ts`**: six POST routes, with JSON bodies checked by the schemas above.

  | Path | Token | 200 reply |
  |---|---|---|
  | `/api/agent/label-transactions`, `/api/agent/propose-rule` | agent | the function's result |
  | `/api/label`, `/api/rules/approve`, `/api/rules/reject`, `/api/rules/remove` | dashboard | the new `Overview` |

  Order: Host and Origin (403), method (405), token (401), then the body. On these paths only POST is allowed
  (`Allow: POST`); everywhere else POST stays 405 as today. A body over 256 KiB gives 413 `Request too large`,
  without buffering the rest. Bad JSON gives 400 `Invalid input`; a schema failure gives 400
  `Invalid input: <path>`, never echoing a value or unknown key. `ChangeError` gives its status and message. The 500
  cases, headers and `no-store` are as for other `/api` replies.
- **`sample.ts`**: `writeSampleData` also deletes the sample set's waiting proposals (files with a valid proposal name
  only, even if damaged).

### `packages/mcp/src`

- **`app-client.ts`**: `sendChange(dataDir: string, name: string, body: unknown): Promise<string>` POSTs JSON to
  `/api/agent/<name>`, sharing `fetchReport`'s session, timeout and error rules.
- **`server.ts`**: `label_transactions` and `propose_merchant_rule`, using the shared schemas, with annotations
  `readOnlyHint: false, destructiveHint: false, idempotentHint: true`. Results and errors have the same form as the
  read tools. Descriptions say: labels apply at once, but never replace the user's choice or an approved rule; find
  work with `list_transactions` and `category: "unlabeled"`; a rule does nothing until the user approves it in the
  dashboard; `merchant` must be copied exactly; `transfer`, `card_payment` and `loan_payment` take a transaction out
  of money in and out, so use them only for moves between the user's own accounts.

### `packages/web/src`

- **`load.ts`**: `postChange(token: string, path: string, body: unknown): Promise<LoadState>`, with the same result
  rules as `loadOverview`.
- **`App.tsx`**: on `loaded`, replace the overview in place, keeping search, "Show more" and the chosen month. On
  `locked`, show the locked page. On `error`, keep the data and show the message. One change at a time: while saving,
  controls have `aria-disabled="true"` (not `disabled`, which would lose keyboard focus) and further changes are
  ignored. A line that stays visible at the bottom of the window shows `Saving...` then `Saved` (`aria-live="polite"`,
  not `role="status"`), or the error (`role="alert"`).
- **`TransactionsSection.tsx`**: the Category cell is a `<select>` with every category (`categoryLabel` text), named
  `Category for <description shown>, <formatDay(date)>`. It saves on change. Unlabeled rows start on a disabled
  `Unlabeled` option, which other rows don't have.
- **`SpendingSection.tsx`** (after "Money in and out"): heading `Spending by category`, a `Month` select (newest
  first and chosen at first, ` (so far)` on the current month), the total, and a table of Category, Share (`-` if
  null) and Amount. A month without groups says `No spending this month.` With no months, the section is left out.
- **`RulesSection.tsx`** (before "Transactions"): left out when there are no proposals and no rules.
  - Heading `Suggested rules`, when any wait: `Always label <merchant> as <Category>`,
    `Matches <n> transactions and changes <m>. Labels you set yourself stay.`, and buttons `Approve` and `Reject`.
  - Heading `Your rules`, when any exist: merchant, category, number of matches, and a `Remove` button.
  - Each button's accessible name includes the merchant. Use "transaction" when n is 1.

### Docs

README: six tools, what the two new ones change, and that `npm run sample-data` also clears suggestions.
`docs/architecture.md`: which category wins, that rules apply on read, the format of a rule proposal, and that the
agent's token can now set labels and suggest rules but not approve them.

## Acceptance criteria

- **AC1** `npm ci && npm test` exits 0. Existing tests change only where this spec changes behaviour (tool count, new
  overview fields, the category cell, section headings).
- **AC2** `effectiveLabels` and `ruleEffect` tests cover each step of the order, merchants needing cleaning, letter
  case, null merchants, ids and merchants named `constructor`, orphan labels, and unchanged inputs.
- **AC3** For `generateSampleData("2026-12-22")`, each `spendingByMonth` total equals that month's `outCents`
  formatted, and its groups match `moneyFlowReport`.
- **AC4** `labelTransactions` never changes a user label or a transaction covered by a rule; it reports mixed batches
  correctly; 0 and 101 items and repeated ids are refused with nothing written.
- **AC5** After approval, a rule changes matching transactions in `/api/overview` and all agent reports, including
  a transaction added later, but not ones the user labeled. `labels.json` is unchanged. Removing the rule restores
  the earlier categories.
- **AC6** `proposeRule` tests cover each case above; a replaced proposal's old id gives 404 on approve. A proposal
  changes no category.
- **AC7** Twenty parallel `setUserLabel` calls on different ids all end up in `labels.json`.
- **AC8** HTTP tests for all six routes: success, wrong token (the agent token gets 401 on every dashboard route),
  missing token, wrong Host or Origin, GET gives 405 with `Allow: POST`, bad JSON, bad input without echo, 413,
  damaged file 500, and `no-store`. POST to the older routes is still 405.
- **AC9** Path tricks as a proposal id (`../rules`) are refused and touch no file.
- **AC10** An SDK client lists exactly six tools, with `readOnlyHint` true on the four old ones only. Both new tools
  work against a running server, and say the app isn't running when it is stopped.
- **AC11** Dashboard tests: changing a category sends the right request and updates the row, spending and cash flow
  while the search text stays; a failure keeps the old value and shows the message; a second change while saving
  sends nothing; approve, reject and remove work; a merchant such as `<img src=x>` shows as text.
- **AC12** `npm run sample-data` removes waiting proposals and rules. The "no zod in the web bundle" test passes.
  Tests use only temporary data directories, and `git status` is clean afterwards.
- **AC13** README.md and `docs/architecture.md` are updated.

## Test command

`npm test`

## Assumptions

- **Approval is part of this job.** The backlog has a later Proposals feature, but a proposed rule is useless without
  a way to approve it. This builds only approve and reject for rules, in the `proposals/` folder the architecture
  names, with a `kind` field so other kinds can follow.
- **Rules beat the agent's labels.** The architecture only says the user beats the agent. An approved rule is the
  user's decision, and otherwise it would change little, since most sample transactions already have agent labels.
- **Removing a rule** is included because an approved mistake would otherwise be permanent.
- **Correcting one transaction** affects only that transaction; it doesn't create a rule.
- **The agent sees spending by category already**, through `get_money_flow`, so it gets no new read tool. The new part
  is the dashboard section.
- **Unlabeled spending** is shown as its own row, refunds reduce their category, and pending transactions count, as in
  the existing reports.
- **Changes the agent makes** appear after a reload or the user's next change; live updates belong to the chart job.
- **Merchants that look alike after cleaning** (long numbers masked, text cut at 120 characters) share a rule.
- **The agent's token gains write access**, limited to labels and suggestions. The architecture plans this, but it
  may still need the user's approval at merge, as in job 004.
