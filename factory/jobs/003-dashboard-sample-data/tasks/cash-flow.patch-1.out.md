# patch cash-flow.patch-1

target: packages/shared/src/cash-flow.ts
markers: list-months, monthly-cash-flow

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix two functions in `packages/shared/src/cash-flow.ts`:
1. `listMonths`
2. `monthlyCashFlow`

The issues are related to `noUncheckedIndexedAccess` being enabled in TypeScript, which means array access and record access can return `undefined`.

Fix instructions:
1. In `listMonths`, avoid destructuring `split()`. Instead use:
   `let year = Number(latest.slice(0, 4)); let month = Number(latest.slice(5, 7));`
   and for earliest:
   `const earliestYear = Number(earliest.slice(0, 4)); const earliestMonth = Number(earliest.slice(5, 7));`
2. In `monthlyCashFlow`, use non-null assertions for `sortedMonths[0]` and `sortedMonths[sortedMonths.length - 1]` since the list is guaranteed non-empty.
3. Use `labels[tx.id]!.category` after the `Object.hasOwn` check.

Let's carefully rewrite the functions.

Current `listMonths`:
```ts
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
```

Fixed `listMonths`:
```ts
function listMonths(earliest: string, latest: string): string[] {
  const result: string[] = [];
  let year = Number(latest.slice(0, 4));
  let month = Number(latest.slice(5, 7));
  const earliestYear = Number(earliest.slice(0, 4));
  const earliestMonth = Number(earliest.slice(5, 7));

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
```

Current `monthlyCashFlow`:
```ts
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

Fixed `monthlyCashFlow`:
```ts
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
  const monthList = listMonths(sortedMonths[0]!, sortedMonths[sortedMonths.length - 1]!);

  const cashFlow = new Map<string, { inCents: number; outCents: number }>();
  for (const m of monthList) {
    cashFlow.set(m, { inCents: 0, outCents: 0 });
  }

  const ignoredLabels = new Set(["transfer", "card_payment", "loan_payment"]);

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const cf = cashFlow.get(month)!;

    if (Object.hasOwn(labels, tx.id)) {
      if (ignoredLabels.has(labels[tx.id]!.category)) {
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

Wait, I should check if `acctType` could be undefined. `accountTypes.get(tx.accountId)` returns `Account["type"] | undefined`. But the code compares it to `"credit" || "loan"`, which is fine in TS because it's a conditional. Actually, `acctType === "credit"` will narrow it or just work. It's fine.

Let's double check the exact fix instructions:
1. In listMonths, avoid destructuring split(): use `let year = Number(latest.slice(0, 4)); let month = Number(latest.slice(5, 7));` and the same with const for the earliest values.
2. In monthlyCashFlow, use `sortedMonths[0]!` and `sortedMonths[sortedMonths.length - 1]!` (the list is non-empty there).
3. Use `labels[tx.id]!.category` after the Object.hasOwn check.

Everything matches. I will write the functions exactly as requested.

One minor point: `cf.inCents || 0` and `cf.outCents || 0` might trigger `noUnusedLocals` or similar? No, it's fine. But `cf.inCents || 0` is used to avoid `-0` as per the comment "No value is ever -0." Actually, `0 - 0` is `-0` in JS, so `(cf.inCents || 0) - (cf.outCents || 0)` handles it. Wait, if `outCents` is `-5`, `-5 || 0` is `-5`. So it's fine.

Let's construct the code carefully.

For `listMonths`:
```ts
/**
 * Every calendar month from `latest` back to `earliest`, both included, newest first. Both are
 * "YYYY-MM" and earliest <= latest (plain string comparison).
 * listMonths("2025-11", "2026-02") is ["2026-02", "2

### Tool write_function

```
{"marker":"list-months","code":"/**\n * Every calendar month from `latest` back to `earliest`, both included, newest first. Both are\n * \"YYYY-MM\" and earliest <= latest (plain string comparison).\n * listMonths(\"2025-11\", \"2026-02\") is [\"2026-02\", \"2026-01\", \"2025-12\", \"2025-11\"].\n * listMonths(\"2026-12\", \"2026-12\") is [\"2026-12\"].\n */\nfunction listMonths(earliest: string, latest: string): string[] {\n  const result: string[] = [];\n  let year = Number(latest.slice(0, 4));\n  let month = Number(latest.slice(5, 7));\n  const earliestYear = Number(earliest.slice(0, 4));\n  const earliestMonth = Number(earliest.slice(5, 7));\n\n  while (year > earliestYear || (year === earliestYear && month >= earliestMonth)) {\n    result.push(`${year}-${String(month).padStart(2, \"0\")}`);\n    month--;\n    if (month < 1) {\n      month = 12;\n      year--;\n    }\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 24 lines between the list-months markers; still to write: monthly-cash-flow
```

### Tool write_function

```
{"marker":"monthly-cash-flow","code":"/**\n * Money in and out for every calendar month from the earliest to the latest transaction date,\n * newest first, with zeros for months without activity. Pure: changes none of its inputs. The\n * transactions may be in any order. No transactions: [].\n * Rules, per transaction (its month is the first 7 characters of `date`):\n * 1. Labeled \"transfer\", \"card_payment\" or \"loan_payment\": ignored in the sums (its month still\n *    counts towards the range of months).\n * 2. Negative amount: its absolute value is added to outCents.\n * 3. Positive amount on an account whose type is \"credit\" or \"loan\" (a refund): subtracted from\n *    outCents, which can therefore be negative.\n * 4. Any other positive amount, including on an accountId not in `accounts`: added to inCents.\n * Pending and unlabeled transactions count. A transaction's label is labels[transaction.id] only\n * if Object.hasOwn(labels, transaction.id), so an id such as \"constructor\" is safe.\n * netCents = inCents - outCents. No value is ever -0.\n */\nexport function monthlyCashFlow(\n  accounts: Account[],\n  transactions: Transaction[],\n  labels: Record<string, Label>,\n): MonthlyCashFlow[] {\n  if (transactions.length === 0) return [];\n\n  const accountTypes = new Map<string, Account[\"type\"]>();\n  for (const acc of accounts) {\n    accountTypes.set(acc.id, acc.type);\n  }\n\n  const monthSet = new Set<string>();\n  for (const tx of transactions) {\n    monthSet.add(tx.date.slice(0, 7));\n  }\n\n  const sortedMonths = [...monthSet].sort();\n  const monthList = listMonths(sortedMonths[0]!, sortedMonths[sortedMonths.length - 1]!);\n\n  const cashFlow = new Map<string, { inCents: number; outCents: number }>();\n  for (const m of monthList) {\n    cashFlow.set(m, { inCents: 0, outCents: 0 });\n  }\n\n  const ignoredLabels = new Set([\"transfer\", \"card_payment\", \"loan_payment\"]);\n\n  for (const tx of transactions) {\n    const month = tx.date.slice(0, 7);\n    const cf = cashFlow.get(month)!;\n\n    if (Object.hasOwn(labels, tx.id)) {\n      if (ignoredLabels.has(labels[tx.id]!.category)) {\n        continue;\n      }\n    }\n\n    if (tx.amountCents < 0) {\n      cf.outCents += Math.abs(tx.amountCents);\n    } else if (tx.amountCents > 0) {\n      const acctType = accountTypes.get(tx.accountId);\n      if (acctType === \"credit\" || acctType === \"loan\") {\n        cf.outCents -= tx.amountCents;\n      } else {\n        cf.inCents += tx.amountCents;\n      }\n    }\n  }\n\n  return monthList.map(m => {\n    const cf = cashFlow.get(m)!;\n    return {\n      month: m,\n      inCents: cf.inCents || 0,\n      outCents: cf.outCents || 0,\n      netCents: (cf.inCents || 0) - (cf.outCents || 0),\n    };\n  });\n}"}
```

→

```
OK: wrote 74 lines between the monthly-cash-flow markers; all functions written
```

## Stopped: every marker written
