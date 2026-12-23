target: packages/shared/src/reports.ts
markers: cash-flow-report

## Current code
```ts
/**
 * Money in and out by month. Takes monthlyCashFlow(accounts, transactions, labels) (newest
 * first), drops months after input.toMonth (if given), and keeps the newest input.months.
 * totals covers the months returned; earlierMonths counts the older ones left out.
 * Each month: { month, in, out, net } with formatCents strings. No data: zero totals, 0, [].
 */
export function cashFlowReport(data: DataSet, input: CashFlowInput): CashFlowReport {
  const monthly = monthlyCashFlow(data.accounts, data.transactions, data.labels);

  let filtered = monthly;
  if (input.toMonth !== undefined) {
    filtered = monthly.filter((m) => m.month <= input.toMonth);
  }

  const keep = Math.min(input.months, filtered.length);
  const months = filtered.slice(0, keep);
  const earlierMonths = filtered.length - keep;

  let totalIn = 0;
  let totalOut = 0;
  for (const m of months) {
    totalIn += m.inCents;
    totalOut += m.outCents;
  }

  return {
    totals: formatTotals(totalIn, totalOut),
    earlierMonths,
    months: months.map((m) => ({
      month: m.month,
      in: formatCents(m.inCents),
      out: formatCents(m.outCents),
      net: formatCents(m.netCents),
    })),
  };
}
```

## Output
```
packages/shared/src/reports.ts(283,49): error TS18048: 'input.toMonth' is possibly 'undefined'.
```

## Diagnosis and fixes
cash-flow-report: input.toMonth is string | undefined and its narrowing is lost inside the arrow callback. Copy it first (const toMonth = input.toMonth;) and test that const in the filter. No casts, no '!'.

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

