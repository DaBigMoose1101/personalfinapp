# patch forecast.patch-3

target: packages/shared/src/forecast.ts
markers: recurring-dates

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix a TypeScript function `recurringDates` in `packages/shared/src/forecast.ts`.
The issue is that `tsconfig` has `noUncheckedIndexedAccess` enabled, so accessing `scheduled[0]` gives `string | undefined`, which causes a type error when comparing with `asOf`.
The fix instructed is to add a non-null assertion `!` to indexed values, specifically `scheduled[0]!`.

Let's look at the code:
```ts
  if (scheduled[0] <= asOf) {
```
Should become:
```ts
  if (scheduled[0]! <= asOf) {
```

Wait, are there any other indexed accesses?
`scheduled.slice(1)` is fine.
The diagnosis says: "TS errors are on these lines: recurring-dates: `if (scheduled[0] <= asOf) {`"

So I just need to change `scheduled[0]` to `scheduled[0]!`.

Let's write the corrected function.

```ts
/**
 * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the
 * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day
 * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`
 * is not after asOf.
 * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
 * ["2026-03-11", "2026-03-15", "2026-03-22"].
 */
export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  if (until <= asOf) return [];

  const scheduled = scheduledDates(item, until);
  if (scheduled.length === 0) return [];

  // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf
  if (scheduled[0]! <= asOf) {
    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];
    // Filter to dates > asOf
    return adjusted.filter(d => d > asOf);
  }

  // First scheduled date is after asOf, just filter
  return scheduled.filter(d => d > asOf);
}
```

Wait, does `scheduled[0]!` work? Yes.
Is there any other place? No.

I will call `write_function` with the marker `recurring-dates` and the corrected code.
Check constraints: "Keep the doc comments. No new imports, top-level functions or constants."
"Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used (for example `dates[i]!`, `data.labels[tx.id]!.category`, `const lastYear = parts[0]!;`). Change nothing else."

I'll produce the exact function.
Let's verify the signature matches exactly.
`export function recurringDates(item: Schedule, asOf: string, until: string): string[] {`
Matches.

One minor point: `scheduled[0]! <= asOf` is correct.

Proceeding. 
I will format the code exactly as requested.
No extra fluff.
I'll call the tool. 
Wait, should I include the full function body? Yes.
"Call it once for every marker in the brief. Each OK says which markers are still left."
I'll just write it out.
Done. 
Let's generate the tool call. 
Actually, I'll double check the exact text to replace.
The prompt says:
```ts
// FACTORY:BEGIN recurring-dates
/**
 * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the
 * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day
 * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`
 * is not after asOf.
 * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
 * ["2026-03-11", "2026-03-15", "2026-03-22"].
 */
export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  if (until <= asOf) return [];

  const scheduled = scheduledDates(item, until);
  if (scheduled.length === 0) return [];

  // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf
  if (scheduled[0] <= asOf) {
    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];
    // Filter to dates > asOf
    return adjusted.filter(d => d > asOf);
  }

  // First scheduled date is after asOf, just filter
  return scheduled.filter(d => d > asOf);
}
// FACTORY:END recurring-dates
```

I will change `scheduled[0]` to `scheduled[0]!`.

Ready. 
Calling tool. 
Wait, the prompt says "Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used". There's only one instance: `scheduled[0]`.

I will produce the code now. 
Tool call: `write_function(marker="recurring-dates", code=...)`
Done. 
Proceeding. 
(Self-Correction/Verification during thought)
Is there any chance `scheduled` could be empty when accessing `scheduled[0]!`? The code checks `if (scheduled.length === 0) return [];` right before, so it's safe. The `!` is just for TypeScript's `noUncheckedIndexedAccess`.

All good.

### Tool write_function

```
{"marker":"recurring-dates","code":"/**\n * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the\n * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day\n * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`\n * is not after asOf.\n * Example: \"week\", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives\n * [\"2026-03-11\", \"2026-03-15\", \"2026-03-22\"].\n */\nexport function recurringDates(item: Schedule, asOf: string, until: string): string[] {\n  if (until <= asOf) return [];\n\n  const scheduled = scheduledDates(item, until);\n  if (scheduled.length === 0) return [];\n\n  // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf\n  if (scheduled[0]! <= asOf) {\n    const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];\n    // Filter to dates > asOf\n    return adjusted.filter(d => d > asOf);\n  }\n\n  // First scheduled date is after asOf, just filter\n  return scheduled.filter(d => d > asOf);\n}"}
```

→

```
OK: wrote 24 lines between the recurring-dates markers; all functions written
```

## Stopped: every marker written
