target: packages/server/src/receipts.ts
markers: check-receipt-date

## Functions (current code)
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
  const earliest = bank.reduce((min, t) => (t.date < min ? t.date : min), bank[0].date);
  if (date < earliest) {
    throw new ChangeError(400, BEFORE_BANK_DATA);
  }
}
```
## Output
tsc: TS2532 "Object is possibly 'undefined'" on bank[0].date.

## Diagnosis and fixes
1. noUncheckedIndexedAccess: write bank[0]!.date. Change nothing else.

## Context
Do not read any file.

## Tests
packages/server/src/receipts.test.ts: checkReceiptDate

## Constraints
No new top-level functions or imports. Pass the code without FACTORY marker lines.
