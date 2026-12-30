# patch receipts.ts.patch-3

target: packages/server/src/receipts.ts
markers: check-receipt-date

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix a TypeScript function in `packages/server/src/receipts.ts`.
The marker is `check-receipt-date`.
The current code has a TypeScript error: `TS2532 "Object is possibly 'undefined'" on bank[0].date.`
The diagnosis says: `noUncheckedIndexedAccess: write bank[0]!.date. Change nothing else.`

So I need to change `bank[0].date` to `bank[0]!.date` in the `reduce` function.

Current code:
```ts
const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0].date);
```

Fixed code:
```ts
const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0]!.date);
```

I will call `write_function` with the marker `check-receipt-date` and the corrected function.

Let's verify the function signature and doc comment:
```ts
/**
 * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if
 * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.
 */
export function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {
  if (date > today) {
    throw new ChangeError(400, FUTURE_DATE);
  }
  if (bank.length === 0) {
    throw new ChangeError(400, BEFORE_BANK_DATA);
  }
  const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0]!.date);
  if (date < earliest) {
    throw new ChangeError(400, BEFORE_BANK_DATA);
  }
}
```

This matches the requirement. I'll write it out.
Check constraints: "Do not read any file." "Pass the code without FACTORY marker lines." "Keep each signature byte-for-byte". "Change nothing else."

Ready.
I will call `write_function`.

### Tool write_function

```
{"marker":"check-receipt-date","code":"/**\n * Throws ChangeError(400, FUTURE_DATE) if date > today, else ChangeError(400, BEFORE_BANK_DATA) if\n * `bank` is empty or date is before its earliest transaction date. Dates are YYYY-MM-DD strings.\n */\nexport function checkReceiptDate(date: string, today: string, bank: Transaction[]): void {\n  if (date > today) {\n    throw new ChangeError(400, FUTURE_DATE);\n  }\n  if (bank.length === 0) {\n    throw new ChangeError(400, BEFORE_BANK_DATA);\n  }\n  const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0]!.date);\n  if (date < earliest) {\n    throw new ChangeError(400, BEFORE_BANK_DATA);\n  }\n}"}
```

→

```
OK: wrote 16 lines between the check-receipt-date markers; all functions written
```

## Stopped: every marker written
