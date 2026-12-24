# patch reports.patch-1

target: packages/shared/src/reports.ts
markers: debt-payoff-report

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `debtPayoffReport` function in `packages/shared/src/reports.ts`.
The error is `TS2339: Property 'interestCents' does not exist on type 'DebtPlanReport'`.
The diagnosis says `highestRate` and `smallestBalance` are formatted reports, which don't have `interestCents`.
The fix instruction says: "Compute interestSaved from `payoff.smallestBalance.interestCents - payoff.highestRate.interestCents`, when both payoff plans are not null; else null."

Let's look at the current code:
```ts
  const interestSaved = (highestRate !== null && smallestBalance !== null)
    ? formatCents(smallestBalance.interestCents - highestRate.interestCents)
    : null;
```

I need to change it to use `payoff.smallestBalance.interestCents` and `payoff.highestRate.interestCents`.

Let's check the types in `debt-payoff.ts` to be sure, though the instruction is explicit.
`payoff` is of type `DebtPayoff`.
`payoff.highestRate` and `payoff.smallestBalance` are of type `PayoffPlan | null`.
`PayoffPlan` should have `interestCents`.

The fix is straightforward:
```ts
  const interestSaved = (payoff.highestRate !== null && payoff.smallestBalance !== null)
    ? formatCents(payoff.smallestBalance.interestCents - payoff.highestRate.interestCents)
    : null;
```

Wait, the prompt says: "Compute interestSaved from payoff.smallestBalance.interestCents - payoff.highestRate.interestCents, when both payoff plans are not null; else null."

I will write the corrected function.

Let's double check the exact signature and doc comment to keep them unchanged.
```ts
/**
 * The comparison for the agent, with exactly the keys of DebtPayoffReport, in that order. asOf is
 * copied; extraPayment and monthlyPayment are formatCents of extraCents and monthlyCents. Each
 * debt, in order, is { accountId, owed: formatCents(owedCents), aprPercent, minimumPayment:
 * formatCents(minimumCents) or null when unknown, included: aprPercent and minimumCents are both
 * not null (0 counts as known), untrusted: { name } }; no lenderApr/lenderMinimum. highestRate and
 * smallestBalance are debtPlanReport of each plan. interestSaved is formatCents(smallestBalance
 * interestCents - highestRate interestCents) (may be negative or "$0.00"), null if either plan is
 * null. assumptions is a copy. No *Cents key, and no name outside `untrusted`. Changes no input.
 */
export function debtPayoffReport(payoff: DebtPayoff): DebtPayoffReport {
  const debts = payoff.debts.map((d) => ({
    accountId: d.accountId,
    owed: formatCents(d.owedCents),
    aprPercent: d.aprPercent,
    minimumPayment: d.minimumCents === null ? null : formatCents(d.minimumCents),
    included: d.aprPercent !== null && d.minimumCents !== null,
    untrusted: { name: d.name },
  }));

  const highestRate = debtPlanReport(payoff.highestRate);
  const smallestBalance = debtPlanReport(payoff.smallestBalance);

  const interestSaved = (payoff.highestRate !== null && payoff.smallestBalance !== null)
    ? formatCents(payoff.smallestBalance.interestCents - payoff.highestRate.interestCents)
    : null;

  return {
    asOf: payoff.asOf,
    extraPayment: formatCents(payoff.extraCents),
    monthlyPayment: formatCents(payoff.monthlyCents),
    debts,
    highestRate,
    smallestBalance,
    interestSaved,
    assumptions: [...payoff.assumptions],
  };
}
```

Check constraints: "Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Keep behaviour otherwise unchanged."
The change is exactly what's requested.

I will call `write_function` with the marker `debt-payoff-report` and the corrected code.
No other changes needed.
Proceeding. 
Let's verify the code block formatting for `write_function`.
It expects the full function including doc comment and signature.
I'll provide it exactly.
Done. 
Let's generate the tool call. 
Wait, checking `payoff.highestRate` and `payoff.smallestBalance` types. They are `PayoffPlan | null`. `PayoffPlan` has `interestCents`. This matches.
Everything looks solid.
I will produce the call. 
One minor point: `payoff.highestRate !== null && payoff.smallestBalance !== null` is correct.
Ready. 
Output matches requirement.
Proceeds. 
`write_function(marker="debt-payoff-report", code=...)`
Done. 
[Self-Correction/Verification during thought]
Is there any chance `payoff.highestRate` and `payoff.smallestBalance` could be undefined? The type says `DebtPayoff`, so they are properties. The null check handles it.
The code looks correct.
I will generate the response. 
All steps followed.
Proceeds. 
`write_function` call next. 
[Output Generation] -> *Proceeds*

### Tool write_function

```
{"marker":"debt-payoff-report","code":"/**\n * The comparison for the agent, with exactly the keys of DebtPayoffReport, in that order. asOf is\n * copied; extraPayment and monthlyPayment are formatCents of extraCents and monthlyCents. Each\n * debt, in order, is { accountId, owed: formatCents(owedCents), aprPercent, minimumPayment:\n * formatCents(minimumCents) or null when unknown, included: aprPercent and minimumCents are both\n * not null (0 counts as known), untrusted: { name } }; no lenderApr/lenderMinimum. highestRate and\n * smallestBalance are debtPlanReport of each plan. interestSaved is formatCents(smallestBalance\n * interestCents - highestRate interestCents) (may be negative or \"$0.00\"), null if either plan is\n * null. assumptions is a copy. No *Cents key, and no name outside `untrusted`. Changes no input.\n */\nexport function debtPayoffReport(payoff: DebtPayoff): DebtPayoffReport {\n  const debts = payoff.debts.map((d) => ({\n    accountId: d.accountId,\n    owed: formatCents(d.owedCents),\n    aprPercent: d.aprPercent,\n    minimumPayment: d.minimumCents === null ? null : formatCents(d.minimumCents),\n    included: d.aprPercent !== null && d.minimumCents !== null,\n    untrusted: { name: d.name },\n  }));\n\n  const highestRate = debtPlanReport(payoff.highestRate);\n  const smallestBalance = debtPlanReport(payoff.smallestBalance);\n\n  const interestSaved = (payoff.highestRate !== null && payoff.smallestBalance !== null)\n    ? formatCents(payoff.smallestBalance.interestCents - payoff.highestRate.interestCents)\n    : null;\n\n  return {\n    asOf: payoff.asOf,\n    extraPayment: formatCents(payoff.extraCents),\n    monthlyPayment: formatCents(payoff.monthlyCents),\n    debts,\n    highestRate,\n    smallestBalance,\n    interestSaved,\n    assumptions: [...payoff.assumptions],\n  };\n}"}
```

→

```
OK: wrote 38 lines between the debt-payoff-report markers; all functions written
```

## Stopped: every marker written
