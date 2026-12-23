target: packages/shared/src/cash-flow.ts
markers: list-months, monthly-cash-flow

## Current code
```ts
/**
 * Every calendar month from `latest` back to `earliest`, both included, newest first. Both are
 * "YYYY-MM" and earliest <= latest (plain string comparison).
 * listMonths("2025-11", "2026-02") is ["2026-02", "2026-01", "2025-12", "2025-11"].
 * listMonths("2026-12", "2026-12") is ["2026-12"].
 */
function listMonths(earliest: string, latest: string): string[] {
  const result: string[] = [];
  let [year, month] = latest.split("-").map(Number);
  const [earliestYear, earliestMonth] = earliest.split("-").map(Number);

  while (year > earliestYear || (year === earliestYear && month >= earliestMonth)) {
    result.push(`${year}-${String(month).padStart(2, "0")}`);
    month--;
    if (month < 1) {
      month = 12;
      year--;
    }
  }

  return result;
}

/**
 * Money in and out for every calendar month from the earliest to the latest transaction date,
 * newest first, with zeros for months without activity. Pure: changes none of its inputs. The
 * transactions may be in any order. No transactions: [].
 * Rules, per transaction (its month is the first 7 characters of `date`):
 * 1. Labeled "transfer", "card_payment" or "loan_payment": ignored in the sums (its month still
 *    counts towards the range of months).
 * 2. Negative amount: its absolute value is added to outCents.
 * 3. Positive amount on an account whose type is "credit" or "loan" (a refund): subtracted from
 *    outCents, which can therefore be negative.
 * 4. Any other positive amount, including on an accountId not in `accounts`: added to inCents.
 * Pending and unlabeled transactions count. A transaction's label is labels[transaction.id] only
 * if Object.hasOwn(labels, transaction.id), so an id such as "constructor" is safe.
 * netCents = inCents - outCents. No value is ever -0.
 */
export function monthlyCashFlow(
  accounts: Account[],
  transactions: Transaction[],
  labels: Record<string, Label>,
): MonthlyCashFlow[] {
  if (transactions.length === 0) return [];

  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of accounts) {
    accountTypes.set(acc.id, acc.type);
  }

  const monthSet = new Set<string>();
  for (const tx of transactions) {
    monthSet.add(tx.date.slice(0, 7));
  }

  const sortedMonths = [...monthSet].sort();
  const monthList = listMonths(sortedMonths[0], sortedMonths[sortedMonths.length - 1]);

  const cashFlow = new Map<string, { inCents: number; outCents: number }>();
  for (const m of monthList) {
    cashFlow.set(m, { inCents: 0, outCents: 0 });
  }

  const ignoredLabels = new Set(["transfer", "card_payment", "loan_payment"]);

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const cf = cashFlow.get(month)!;

    if (Object.hasOwn(labels, tx.id)) {
      if (ignoredLabels.has(labels[tx.id].category)) {
        continue;
      }
    }

    if (tx.amountCents < 0) {
      cf.outCents += Math.abs(tx.amountCents);
    } else if (tx.amountCents > 0) {
      const acctType = accountTypes.get(tx.accountId);
      if (acctType === "credit" || acctType === "loan") {
        cf.outCents -= tx.amountCents;
      } else {
        cf.inCents += tx.amountCents;
      }
    }
  }

  return monthList.map(m => {
    const cf = cashFlow.get(m)!;
    return {
      month: m,
      inCents: cf.inCents || 0,
      outCents: cf.outCents || 0,
      netCents: (cf.inCents || 0) - (cf.outCents || 0),
    };
  });
}
```

## Output (tsc; tests pass)
```
cash-flow.ts listMonths: 'year', 'month', 'earliestYear', 'earliestMonth' is possibly 'undefined'
cash-flow.ts: Argument of type 'string | undefined' is not assignable to parameter of type 'string'  (listMonths(sortedMonths[0], sortedMonths[...]))
cash-flow.ts: Object is possibly 'undefined'  (labels[tx.id].category)
```
## Diagnosis
noUncheckedIndexedAccess makes array and record access possibly undefined.
## Fix
1. In listMonths, avoid destructuring split(): use `let year = Number(latest.slice(0, 4)); let month = Number(latest.slice(5, 7));` and the same with const for the earliest values.
2. In monthlyCashFlow, use `sortedMonths[0]!` and `sortedMonths[sortedMonths.length - 1]!` (the list is non-empty there).
3. Use `labels[tx.id]!.category` after the Object.hasOwn check.

## Context
Types are at the top of the file and in ./schemas.ts.

## Tests
packages/shared/src/cash-flow.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. No new imports or functions; keep signatures and doc comments. Do not use `any`.
