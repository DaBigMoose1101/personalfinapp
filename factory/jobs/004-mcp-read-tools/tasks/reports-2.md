target: packages/shared/src/reports.ts
markers: matches-search, transactions-report, build-side, money-flow-report

## Functions
```ts
/**
 * True if every whitespace-separated word of `search` appears, ignoring case (toLowerCase), in
 * `merchant` or in `description` (each word may be in either one). Words are plain text, never
 * patterns. A search that is empty or all whitespace matches everything.
 */
function matchesSearch(search: string, merchant: string | null, description: string): boolean {
  throw new Error("not implemented");
}

/**
 * One page of the matching transactions, newest first: `date` then `id`, both descending (plain
 * string comparison with < and >, not localeCompare).
 * Filters combine with AND, each applied only when given: date >= input.from; date <= input.to;
 * accountId === input.accountId; input.category against labelOf (where "unlabeled" means null);
 * matchesSearch(input.search, cleanMerchant(merchant), cleanBankText(description)).
 * An input.accountId that is not the id of an account in data.accounts throws
 * ReportInputError("No account has that id").
 * total and totals cover ALL matches, not just the page; totals sums flowOf(type of the
 * transaction's account, amountCents, labelOf(...)) over them. The page is the matches from
 * input.offset, at most input.limit; an offset past the end gives no rows. nextOffset is
 * offset + limit if more matches remain after the page, else null.
 * Each row: { id, date, accountId, amount (formatCents), category (labelOf), pending,
 * untrusted: { merchant: cleanMerchant(merchant), description: cleanBankText(description) } }.
 * Changes none of its inputs.
 */
export function transactionsReport(data: DataSet, input: TransactionsInput): TransactionsReport {
  throw new Error("not implemented");
}

/**
 * Turns one side's group sums into a Side. `key` says which field each listed group carries:
 * "category" gives { category: name, ... } (name is a Category or null), "merchant" gives
 * { untrusted: { merchant: name }, ... }. A group never has both fields.
 * Order: cents descending; equal cents by name ascending (plain < and >), with a null name
 * after every string. At most `limit` groups are listed; rest is
 * { groups: how many are left, count: sum of their counts, amount: formatCents of their summed
 * cents }, or null if none are left.
 * share is the group's percentage of the side's total (the sum of ALL groups' cents) with one
 * decimal, like "12.3%", or null if that total is zero or negative. Never "-0.0%".
 * amount is formatCents(cents). Does not change `sums`.
 */
function buildSide(sums: GroupSum[], key: "category" | "merchant", limit: number): Side {
  throw new Error("not implemented");
}

/**
 * Where money comes from and goes. Uses the transactions with input.from <= date <= input.to
 * (each bound only when given). For each: flowOf(account type, amountCents, labelOf(...)).
 * period: the first and last date among the transactions in that range (those that contribute
 * nothing included), or null if there are none.
 * comesFrom: transactions with inCents !== 0, summing inCents, ALWAYS grouped by
 * cleanMerchant(merchant). goesTo: transactions with outCents !== 0, summing outCents (refunds
 * are negative), grouped by input.groupBy: labelOf(...) for "category", cleanMerchant(merchant)
 * for "merchant". Transactions without a merchant form one null group, and so do unlabeled ones
 * when grouping by category. A zero contribution is skipped entirely (not counted).
 * Group by exact name using a Map (names are bank text, so never use a plain object's keys).
 * Each side is buildSide(sums, "category" or "merchant", input.limit).
 * totals: in is the sum of comesFrom, out the sum of goesTo (all groups), net their difference.
 * Changes none of its inputs.
 */
export function moneyFlowReport(data: DataSet, input: MoneyFlowInput): MoneyFlowReport {
  throw new Error("not implemented");
}
```

## Context
Read the top of packages/shared/src/reports.ts for the types (DataSet, Totals, AccountsReport, TransactionRow, TransactionsReport, CashFlowReport, Group, Side, MoneyFlowReport, GroupSum, ReportInputError) and imports: cleanBankText(text): string; formatCents(cents): string ("$1,234.56", "-$0.05", -0 gives "$0.00"); flowOf(accountType | undefined, amountCents, category | null): { inCents, outCents }; monthlyCashFlow(accounts, transactions, labels): { month, inCents, outCents, netCents }[] newest first.
Account { id, name, institution, type: "checking"|"savings"|"credit"|"loan", balanceCents, creditLimitCents: number|null }
Transaction { id, accountId, date: "YYYY-MM-DD", amountCents, description: string, merchant: string|null, pending: boolean, pendingTransactionId }
Label { category: Category, setBy }
Already written in the same file, use them: labelOf(labels, id): Category | null; cleanMerchant(merchant: string | null): string | null; formatTotals(inCents, outCents): { in, out, net }.
TransactionsInput: { from?: string; to?: string; accountId?: string; category?: Category | "unlabeled"; search?: string; limit: number; offset: number }
MoneyFlowInput: { from?: string; to?: string; groupBy: "category" | "merchant"; limit: number }

## Tests
packages/shared/src/reports.test.ts: describe transactionsReport and moneyFlowReport

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.
In build-side, a category name has type string | null in GroupSum, but Group.category is Category | null | undefined: narrow without `any` by casting `name as Category | null` (this one cast is allowed). Don't sort arrays you were given in place.
