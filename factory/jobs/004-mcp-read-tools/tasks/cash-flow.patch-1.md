target: packages/shared/src/cash-flow.ts
markers: flow-of, monthly-cash-flow

## Current code
```ts
/**
 * One transaction's contribution to money in and money out, in cents. `accountType` is the type
 * of its account (undefined if the account is unknown); `category` is its label or null.
 * Cases, in order:
 * - category "transfer", "card_payment" or "loan_payment", or amountCents 0 (or -0):
 *   { inCents: 0, outCents: 0 }.
 * - negative amount: { inCents: 0, outCents: -amountCents }.
 * - positive amount on a "credit" or "loan" account (a refund): { inCents: 0, outCents: -amountCents }.
 * - any other positive amount: { inCents: amountCents, outCents: 0 }.
 * No value is ever -0.
 */
export function flowOf(
  accountType: Account["type"] | undefined,
  amountCents: number,
  category: Category | null,
): { inCents: number; outCents: number } {
  if (amountCents === 0) return { inCents: 0, outCents: 0 };

  if (amountCents < 0) {
    return { inCents: 0, outCents: -amountCents };
  }

  if (
    category === "transfer" ||
    category === "card_payment" ||
    category === "loan_payment"
  ) {
    return { inCents: 0, outCents: 0 };
  }

  if (accountType === "credit" || accountType === "loan") {
    return { inCents: 0, outCents: -amountCents };
  }

  return { inCents: amountCents, outCents: 0 };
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
 * Each transaction's contribution is flowOf(account type, amountCents, category), which holds
 * rules 1 to 4; use it rather than repeating them.
 */
export function monthlyCashFlow(
  accounts: Account[],
  transactions: Transaction[],
  labels: Record<string, Label>,
): MonthlyCashFlow[] {
  if (transactions.length === 0) return [];

  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of accounts) accountTypes.set(acc.id, acc.type);

  const monthSet = new Set<string>();
  for (const tx of transactions) monthSet.add(tx.date.slice(0, 7));

  const sortedMonths = [...monthSet].sort();
  const monthList = listMonths(sortedMonths[0]!, sortedMonths[sortedMonths.length - 1]!);

  const cashFlow = new Map<string, { inCents: number; outCents: number }>();
  for (const m of monthList) cashFlow.set(m, { inCents: 0, outCents: 0 });

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const accountType = accountTypes.get(tx.accountId);
    const category = Object.hasOwn(labels, tx.id)
      ? labels[tx.id].category
      : null;
    const contribution = flowOf(accountType, tx.amountCents, category);
    const cf = cashFlow.get(month)!;
    cf.inCents += contribution.inCents;
    cf.outCents += contribution.outCents;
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

## Output
```
packages/shared/src/cash-flow.ts(118,9): error TS2532: Object is possibly 'undefined'.
flow-of.test.ts > flowOf > ignores a transfer: expected { inCents: +0, outCents: 500 } to deeply equal { inCents: +0, outCents: +0 }
cash-flow.test.ts > ignores both sides of a transfer / card_payment / loan_payment: fail for the same reason
```

## Diagnosis and fixes
1. flow-of: the category check comes after the negative-amount case, so a negative transfer counts as money out. The cases are "in order": return zeros for "transfer", "card_payment", "loan_payment" or a zero amount BEFORE looking at the sign.
2. monthly-cash-flow: type error, labels[tx.id] may be undefined under noUncheckedIndexedAccess. Use labels[tx.id]!.category inside the Object.hasOwn branch.

## Context
Types: Account["type"] is "checking"|"savings"|"credit"|"loan"; Category is a string union (packages/shared/src/schemas.ts). listMonths(earliest, latest) already exists in the file.
monthlyCashFlow worked before; keep its behaviour and use flowOf for each transaction's contribution. Its previous body:
```ts
  if (transactions.length === 0) return [];
  const accountTypes = new Map<string, Account["type"]>();
  for (const acc of accounts) accountTypes.set(acc.id, acc.type);
  const monthSet = new Set<string>();
  for (const tx of transactions) monthSet.add(tx.date.slice(0, 7));
  const sortedMonths = [...monthSet].sort();
  const monthList = listMonths(sortedMonths[0]!, sortedMonths[sortedMonths.length - 1]!);
  const cashFlow = new Map<string, { inCents: number; outCents: number }>();
  for (const m of monthList) cashFlow.set(m, { inCents: 0, outCents: 0 });
  // ... per transaction: add its contribution to its month; label = labels[tx.id] only if Object.hasOwn(labels, tx.id)
  return monthList.map(m => {
    const cf = cashFlow.get(m)!;
    return { month: m, inCents: cf.inCents || 0, outCents: cf.outCents || 0, netCents: (cf.inCents || 0) - (cf.outCents || 0) };
  });
```

## Tests
packages/shared/src/flow-of.test.ts and packages/shared/src/cash-flow.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

