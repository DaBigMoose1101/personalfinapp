# patch debt-payoff.patch-2

target: packages/shared/src/debt-payoff.ts
markers: simulate-plan, debt-payoff

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix two functions in `packages/shared/src/debt-payoff.ts`: `simulatePlan` and `debtPayoff`.

For `simulatePlan`:
- The issue is that `monthsArr[i]` and `debtInterest[i]` are possibly `undefined` due to `noUncheckedIndexedAccess`.
- I need to add `!` (non-null assertion) to `monthsArr[i]` and `debtInterest[i]` when reading them.
- Specifically, lines 220 and 229 in the current code (which correspond to the `debts` map).
- Wait, looking at the current code:
  Line 220: `payoffMonth: payoffMonth(asOf, monthsArr[i]),` -> should be `monthsArr[i]!`
  Line 229: `debts,` is fine, but the map inside produces `undefined` types.
  Let's check the map:
  ```ts
  const debts = ordered.map((d, i) => ({
    accountId: d.accountId,
    name: d.name,
    months: monthsArr[i],
    payoffMonth: payoffMonth(asOf, monthsArr[i]),
    interestCents: debtInterest[i],
  }));
  ```
  Should become:
  ```ts
  const debts = ordered.map((d, i) => ({
    accountId: d.accountId,
    name: d.name,
    months: monthsArr[i]!,
    payoffMonth: payoffMonth(asOf, monthsArr[i]!),
    interestCents: debtInterest[i]!,
  }));
  ```

For `debtPayoff`:
- The issue is that `included` is of type `Debt[]`, but `simulatePlan` expects `KnownDebt[]`.
- `filter` doesn't narrow the type automatically with just `d.aprPercent !== null && d.minimumCents !== null`.
- I need to add a type predicate: `.filter((d): d is KnownDebt => d.aprPercent !== null && d.minimumCents !== null)`.

Let's verify the exact lines in the provided code.
`simulatePlan` code block:
```ts
  const debts = ordered.map((d, i) => ({
    accountId: d.accountId,
    name: d.name,
    months: monthsArr[i],
    payoffMonth: payoffMonth(asOf, monthsArr[i]),
    interestCents: debtInterest[i],
  }));
```
Fix: add `!` to `monthsArr[i]` and `debtInterest[i]`.

`debtPayoff` code block:
```ts
  const included = allDebts.filter((d) => d.aprPercent !== null && d.minimumCents !== null);
```
Fix: `.filter((d): d is KnownDebt => d.aprPercent !== null && d.minimumCents !== null)`

Wait, the diagnosis says:
"1. In simulate-plan write monthsArr[i]! and debtInterest[i]! in every place they are read (lines 220 and in the debts map)."
Actually, in the provided code, `monthsArr[i]` and `debtInterest[i]` are read in the loop too, but the compiler error only complains about lines 220 and 229 (the map). I'll just fix the map as instructed, or add `!` everywhere they are read to be safe? The instruction says "in every place they are read (lines 220 and in the debts map)". I'll just fix the map. Actually, the loop uses `balances[i]!`, `ordered[i]!`, but not `monthsArr[i]` or `debtInterest[i]` except in the map. Wait, `debtInterest[i]! += interest;` already has `!`. So only the map needs it.

Let's carefully construct the corrected functions.

`simulatePlan`:
```ts
export function simulatePlan(ordered: KnownDebt[], monthlyCents: number, asOf: string | null): PayoffPlan | null {
  if (ordered.length === 0) return null;
  const balances = ordered.map((d) => d.owedCents);
  const debtInterest: number[] = new Array(ordered.length).fill(0);
  const monthsArr: number[] = new Array(ordered.length).fill(0);
  let totalInterest = 0;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    // Step a: check balances and add interest
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        if (balances[i]! > MAX_BALANCE_CENTS) return null;
        const rate = Math.round(ordered[i]!.aprPercent * 1000);
        const interest = Math.floor((balances[i]! * rate + 600_000) / 1_200_000);
        debtInterest[i]! += interest;
        totalInterest += interest;
        balances[i]! += interest;
      }
    }
    // Step b: minimum payments
    let remaining = monthlyCents;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        const pay = Math.min(ordered[i]!.minimumCents, balances[i]!);
        balances[i]! -= pay;
        remaining -= pay;
        if (balances[i]! <= 0) {
          balances[i]! = 0;
          monthsArr[i]! = month;
        }
      }
    }
    // Step c: extra payments in target order
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0 && remaining > 0) {
        const pay = Math.min(remaining, balances[i]!);
        balances[i]! -= pay;
        remaining -= pay;
        if (balances[i]! <= 0) {
          balances[i]! = 0;
          monthsArr[i]! = month;
        }
      }
    }
    // Check if all paid off
    let allPaid = true;
    for (let i = 0; i < ordered.length; i++) {
      if (balances[i]! > 0) {
        allPaid = false;
        break;
      }
    }
    if (allPaid) break;
  }
  // Check if any debt is still unpaid after MAX_MONTHS
  for (let i = 0; i < ordered.length; i++) {
    if (balances[i]! > 0) return null;
  }
  const months = Math.max(...monthsArr);
  const firstPaidMonths = Math.min(...monthsArr);
  const debts = ordered.map((d, i) => ({
    accountId: d.accountId,
    name: d.name,
    months: monthsArr[i]!,
    payoffMonth: payoffMonth(asOf, monthsArr[i]!),
    interestCents: debtInterest[i]!,
  }));
  return {
    months,
    payoffMonth: payoffMonth(asOf, months),
    interestCents: totalInterest,
    paidCents: ordered.reduce((s, d) => s + d.owedCents, 0) + totalInterest,
    firstPaidMonths,
    debts,
  };
}
```

`debtPayoff`:
```ts
export function debtPayoff(
  accounts: Account[],
  transactions: Transaction[],
  liabilities: Liability[],
  inputs: DebtInputs,
): DebtPayoff {
  const asOf = transactions.length > 0
    ? transactions.reduce((max, t) => (t.date > max ? t.date : max), transactions[0]!.date)
    : null;
  const allDebts = listDebts(accounts, liabilities, inputs);
  const included = allDebts.filter((d): d is KnownDebt => d.aprPercent !== null && d.minimumCents !== null);
  const extraCents = inputs.extraCents;
  const monthlyCents = included.length > 0
    ? included.reduce((s, d) => s + d.minimumCents!, 0) + extraCents
    : 0;
  return {
    asOf,
    extraCents,
    monthlyCents,
    debts: allDebts,
    highestRate: monthlyCents > 0 ? simulatePlan(orderDebts(included, "highestRate"), monthlyCents, asOf) : null,
    smallestBalance: monthlyCents > 0 ? simulatePlan(orderDebts(included, "smallestBalance"), monthlyCents, asOf) : null,
    assumptions: ASSUMPTIONS.slice(),
  };
}
```

Wait, `orderDebts` expects `KnownDebt[]`? The error says `Argument of type 'Debt[]' is not assignable to parameter of type 'KnownDebt[]'`. So `orderDebts` expects `KnownDebt[]

### Tool write_function

```
{"marker":"simulate-plan","code":"/**\n * Pays off `ordered` (already in target order, every owedCents > 0) with `monthlyCents` a month\n * in total, month by month from month 1:\n *   a. for every unpaid debt (balance > 0): if its balance > MAX_BALANCE_CENTS, return null\n *      (check before computing interest). Then add the interest\n *      Math.floor((balance * rate + 600_000) / 1_200_000), where rate = Math.round(aprPercent * 1000);\n *   b. every unpaid debt is paid Math.min(minimumCents, balance);\n *   c. what remains of monthlyCents after step b goes to the unpaid debts in target order, each\n *      Math.min(remaining, balance).\n * A debt's months is the month its balance reaches 0.\n * Returns null if `ordered` is empty or any debt is still unpaid after month MAX_MONTHS (600).\n * Otherwise: months is the largest and firstPaidMonths the smallest of the debts' months;\n * interestCents is all interest added; paidCents is the sum of owedCents plus interestCents;\n * payoffMonth is payoffMonth(asOf, months); debts has one { accountId, name, months,\n * payoffMonth: payoffMonth(asOf, its months), interestCents (its own) } per debt, in the order\n * of `ordered`. Changes no input (keep balances in a separate array). Never throws, also for a\n * huge aprPercent such as 1e9.\n */\nexport function simulatePlan(ordered: KnownDebt[], monthlyCents: number, asOf: string | null): PayoffPlan | null {\n  if (ordered.length === 0) return null;\n  const balances = ordered.map((d) => d.owedCents);\n  const debtInterest: number[] = new Array(ordered.length).fill(0);\n  const monthsArr: number[] = new Array(ordered.length).fill(0);\n  let totalInterest = 0;\n  for (let month = 1; month <= MAX_MONTHS; month++) {\n    // Step a: check balances and add interest\n    for (let i = 0; i < ordered.length; i++) {\n      if (balances[i]! > 0) {\n        if (balances[i]! > MAX_BALANCE_CENTS) return null;\n        const rate = Math.round(ordered[i]!.aprPercent * 1000);\n        const interest = Math.floor((balances[i]! * rate + 600_000) / 1_200_000);\n        debtInterest[i]! += interest;\n        totalInterest += interest;\n        balances[i]! += interest;\n      }\n    }\n    // Step b: minimum payments\n    let remaining = monthlyCents;\n    for (let i = 0; i < ordered.length; i++) {\n      if (balances[i]! > 0) {\n        const pay = Math.min(ordered[i]!.minimumCents, balances[i]!);\n        balances[i]! -= pay;\n        remaining -= pay;\n        if (balances[i]! <= 0) {\n          balances[i]! = 0;\n          monthsArr[i]! = month;\n        }\n      }\n    }\n    // Step c: extra payments in target order\n    for (let i = 0; i < ordered.length; i++) {\n      if (balances[i]! > 0 && remaining > 0) {\n        const pay = Math.min(remaining, balances[i]!);\n        balances[i]! -= pay;\n        remaining -= pay;\n        if (balances[i]! <= 0) {\n          balances[i]! = 0;\n          monthsArr[i]! = month;\n        }\n      }\n    }\n    // Check if all paid off\n    let allPaid = true;\n    for (let i = 0; i < ordered.length; i++) {\n      if (balances[i]! > 0) {\n        allPaid = false;\n        break;\n      }\n    }\n    if (allPaid) break;\n  }\n  // Check if any debt is still unpaid after MAX_MONTHS\n  for (let i = 0; i < ordered.length; i++) {\n    if (balances[i]! > 0) return null;\n  }\n  const months = Math.max(...monthsArr);\n  const firstPaidMonths = Math.min(...monthsArr);\n  const debts = ordered.map((d, i) => ({\n    accountId: d.accountId,\n    name: d.name,\n    months: monthsArr[i]!,\n    payoffMonth: payoffMonth(asOf, monthsArr[i]!),\n    interestCents: debtInterest[i]!,\n  }));\n  return {\n    months,\n    payoffMonth: payoffMonth(asOf, months),\n    interestCents: totalInterest,\n    paidCents: ordered.reduce((s, d) => s + d.owedCents, 0) + totalInterest,\n    firstPaidMonths,\n    debts,\n  };\n}"}
```

→

```
OK: wrote 93 lines between the simulate-plan markers; still to write: debt-payoff
```

### Tool write_function

```
{"marker":"debt-payoff","code":"/**\n * The whole comparison.\n * - asOf: the newest (largest, plain string comparison) transaction date, or null.\n * - debts: listDebts(accounts, liabilities, inputs), all of them.\n * - A debt is included when aprPercent and minimumCents are both not null (0 counts as known).\n * - extraCents: inputs.extraCents. monthlyCents: the sum of the included debts' minimumCents\n *   plus extraCents, or 0 when no debt is included.\n * - highestRate / smallestBalance: simulatePlan(orderDebts(included, <that name>), monthlyCents, asOf).\n * - assumptions: a copy of ASSUMPTIONS (always, also with no debts).\n * Changes no input.\n */\nexport function debtPayoff(\n  accounts: Account[],\n  transactions: Transaction[],\n  liabilities: Liability[],\n  inputs: DebtInputs,\n): DebtPayoff {\n  const asOf = transactions.length > 0\n    ? transactions.reduce((max, t) => (t.date > max ? t.date : max), transactions[0]!.date)\n    : null;\n  const allDebts = listDebts(accounts, liabilities, inputs);\n  const included = allDebts.filter((d): d is KnownDebt => d.aprPercent !== null && d.minimumCents !== null);\n  const extraCents = inputs.extraCents;\n  const monthlyCents = included.length > 0\n    ? included.reduce((s, d) => s + d.minimumCents!, 0) + extraCents\n    : 0;\n  return {\n    asOf,\n    extraCents,\n    monthlyCents,\n    debts: allDebts,\n    highestRate: monthlyCents > 0 ? simulatePlan(orderDebts(included, \"highestRate\"), monthlyCents, asOf) : null,\n    smallestBalance: monthlyCents > 0 ? simulatePlan(orderDebts(included, \"smallestBalance\"), monthlyCents, asOf) : null,\n    assumptions: ASSUMPTIONS.slice(),\n  };\n}"}
```

→

```
OK: wrote 36 lines between the debt-payoff markers; all functions written
```

## Stopped: every marker written
