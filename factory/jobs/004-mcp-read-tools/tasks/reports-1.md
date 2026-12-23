target: packages/shared/src/reports.ts
markers: label-of, clean-merchant, format-totals, accounts-report, cash-flow-report

## Functions
```ts
/**
 * The category of labels[id] if Object.hasOwn(labels, id), else null. So an id such as
 * "constructor" is safe.
 */
function labelOf(labels: Record<string, Label>, id: string): Category | null {
  throw new Error("not implemented");
}

/** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
function cleanMerchant(merchant: string | null): string | null {
  throw new Error("not implemented");
}

/** { in, out, net } as formatCents strings, where net is inCents - outCents. */
function formatTotals(inCents: number, outCents: number): Totals {
  throw new Error("not implemented");
}

/**
 * Balances of every account, in the given order.
 * totals: cash sums the balanceCents of checking and savings accounts; owed is minus the sum of
 * the balanceCents of credit and loan accounts (so a debt is positive); net = cash - owed.
 * transactionDates: the earliest and latest transaction date (the transactions may be in any
 * order), or null if there are no transactions.
 * Each account: { id, type, balance, creditLimit (null if creditLimitCents is null),
 * untrusted: { name, institution } }, with name and institution passed through cleanBankText.
 * Empty data: zero totals ("$0.00"), null, []. Changes none of its inputs.
 */
export function accountsReport(data: DataSet): AccountsReport {
  throw new Error("not implemented");
}

/**
 * Money in and out by month. Takes monthlyCashFlow(accounts, transactions, labels) (newest
 * first), drops months after input.toMonth (if given), and keeps the newest input.months.
 * totals covers the months returned; earlierMonths counts the older ones left out.
 * Each month: { month, in, out, net } with formatCents strings. No data: zero totals, 0, [].
 */
export function cashFlowReport(data: DataSet, input: CashFlowInput): CashFlowReport {
  throw new Error("not implemented");
}
```

## Context
Read the top of packages/shared/src/reports.ts for the types (DataSet, Totals, AccountsReport, TransactionRow, TransactionsReport, CashFlowReport, Group, Side, MoneyFlowReport, GroupSum, ReportInputError) and imports: cleanBankText(text): string; formatCents(cents): string ("$1,234.56", "-$0.05", -0 gives "$0.00"); flowOf(accountType | undefined, amountCents, category | null): { inCents, outCents }; monthlyCashFlow(accounts, transactions, labels): { month, inCents, outCents, netCents }[] newest first.
Account { id, name, institution, type: "checking"|"savings"|"credit"|"loan", balanceCents, creditLimitCents: number|null }
Transaction { id, accountId, date: "YYYY-MM-DD", amountCents, description: string, merchant: string|null, pending: boolean, pendingTransactionId }
Label { category: Category, setBy }
CashFlowInput (packages/shared/src/agent-inputs.ts): { toMonth?: string; months: number }.

## Tests
packages/shared/src/reports.test.ts: describe accountsReport and cashFlowReport

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

