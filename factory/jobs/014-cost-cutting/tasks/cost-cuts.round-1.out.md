# patch cost-cuts.round-1

target: packages/shared/src/cost-cuts.ts
markers: unlabeled-average

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `unlabeledAverage` function in `packages/shared/src/cost-cuts.ts`.
The issue is that `Math.round(-1 / 3)` results in `-0`, and the current check `avg < 0 ? 0 : avg` does not catch `-0` because `-0 < 0` is `false`.
The fix is to change the return line to `return avg > 0 ? avg : 0;`.

Let's verify the current code:
```ts
  const avg = Math.round(sum / months.length);
  return avg < 0 ? 0 : avg;
```

I need to change it to:
```ts
  const avg = Math.round(sum / months.length);
  return avg > 0 ? avg : 0;
```

I will call `write_function` with the marker `unlabeled-average` and the corrected function.
The function signature and doc comment should remain exactly the same.

Let's construct the full function code:
```ts
/**
 * Average unlabeled spending a month over `months` ("YYYY-MM"). Sums
 * flowOf(account type, amountCents, null).outCents over the transactions of data.transactions
 * whose month (first 7 characters of date) is in `months` and that have no label. A transaction
 * has a label only if Object.hasOwn(data.labels, tx.id), so an unlabeled id such as "constructor"
 * counts as unlabeled. The account type is that of the account whose id is tx.accountId, undefined
 * if none. Returns Math.round(sum / months.length); 0 if that is negative (refunds) or `months` is
 * empty. Never -0. Changes none of its input.
 */
export function unlabeledAverage(data: DataSet, months: string[]): number {
  if (months.length === 0) return 0;

  const monthSet = new Set(months);
  const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));

  let sum = 0;
  for (const tx of data.transactions) {
    // Check if month is in months
    if (!monthSet.has(tx.date.slice(0, 7))) continue;

    // Check if unlabeled
    if (Object.hasOwn(data.labels, tx.id)) continue;

    // Get account type
    const accountType = accountTypes.get(tx.accountId);

    // Sum outCents
    const flow = flowOf(accountType, tx.amountCents, null);
    sum += flow.outCents;
  }

  const avg = Math.round(sum / months.length);
  return avg > 0 ? avg : 0;
}
```

Wait, the prompt says: "Replace the return line with `return avg > 0 ? avg : 0;`."
I will apply exactly that.

Let's call `write_function`.

### Tool write_function

```
{"marker":"unlabeled-average","code":"/**\n * Average unlabeled spending a month over `months` (\"YYYY-MM\"). Sums\n * flowOf(account type, amountCents, null).outCents over the transactions of data.transactions\n * whose month (first 7 characters of date) is in `months` and that have no label. A transaction\n * has a label only if Object.hasOwn(data.labels, tx.id), so an unlabeled id such as \"constructor\"\n * counts as unlabeled. The account type is that of the account whose id is tx.accountId, undefined\n * if none. Returns Math.round(sum / months.length); 0 if that is negative (refunds) or `months` is\n * empty. Never -0. Changes none of its input.\n */\nexport function unlabeledAverage(data: DataSet, months: string[]): number {\n  if (months.length === 0) return 0;\n\n  const monthSet = new Set(months);\n  const accountTypes = new Map(data.accounts.map((a) => [a.id, a.type]));\n\n  let sum = 0;\n  for (const tx of data.transactions) {\n    // Check if month is in months\n    if (!monthSet.has(tx.date.slice(0, 7))) continue;\n\n    // Check if unlabeled\n    if (Object.hasOwn(data.labels, tx.id)) continue;\n\n    // Get account type\n    const accountType = accountTypes.get(tx.accountId);\n\n    // Sum outCents\n    const flow = flowOf(accountType, tx.amountCents, null);\n    sum += flow.outCents;\n  }\n\n  const avg = Math.round(sum / months.length);\n  return avg > 0 ? avg : 0;\n}"}
```

→

```
OK: wrote 34 lines between the unlabeled-average markers; all functions written
```

## Stopped: every marker written
