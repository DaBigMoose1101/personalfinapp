target: packages/shared/src/plaid-map.ts
markers: map-liabilities

## Current code

```ts
// FACTORY:BEGIN map-liabilities
/**
 * The debts in /liabilities/get as Liability[], in the order credit, student, mortgage. A null or
 * missing list is empty. An entry with a null account_id is skipped. The first entry per account_id
 * wins (across all three lists).
 * - credit: aprPercent is apr_percentage of the first aprs item whose apr_type is "purchase_apr";
 *   minimumPaymentCents from minimum_payment_amount.
 * - student: aprPercent from interest_rate_percentage; minimumPaymentCents from minimum_payment_amount.
 * - mortgage: aprPercent from interest_rate.percentage; minimumPaymentCents from next_monthly_payment.
 * All use next_payment_due_date for nextPaymentDueDate. A missing, null or negative number gives
 * null (cents are toCents of the amount); a missing or null date gives null. aprPercent is the
 * percentage as Plaid sends it (22.99 stays 22.99).
 */
export function mapLiabilities(liabilities: PlaidLiabilities): Liability[] {
  const seen = new Set<string>();
  const result: Liability[] = [];

  const addIfNew = (entry: Liability): boolean => {
    if (seen.has(entry.accountId)) {
      return false;
    }
    seen.add(entry.accountId);
    result.push(entry);
    return true;
  };

  const toCentsOrNone = (val: number | null | undefined): number | null => {
    if (val == null || val < 0) return null;
    return toCents(val);
  };

  // Credit cards
  const creditList = liabilities.credit;
  if (creditList) {
    for (const c of creditList) {
      if (c.account_id == null) continue;
      // aprPercent: first aprs item with apr_type "purchase_apr"
      let aprPercent: number | null = null;
      if (c.aprs) {
        for (const a of c.aprs) {
          if (a.apr_type === "purchase_apr" && a.apr_percentage != null) {
            aprPercent = a.apr_percentage;
            break;
          }
        }
      }
      const minimumPaymentCents = toCentsOrNone(c.minimum_payment_amount);
      const nextPaymentDueDate = c.next_payment_due_date ?? null;
      addIfNew({
        accountId: c.account_id,
        aprPercent,
        minimumPaymentCents,
        nextPaymentDueDate,
      });
    }
  }

  // Student loans
  const studentList = liabilities.student;
  if (studentList) {
    for (const s of studentList) {
      if (s.account_id == null) continue;
      const aprPercent = s.interest_rate_percentage != null ? s.interest_rate_percentage : null;
      const minimumPaymentCents = toCentsOrNone(s.minimum_payment_amount);
      const nextPaymentDueDate = s.next_payment_due_date ?? null;
      addIfNew({
        accountId: s.account_id,
        aprPercent,
        minimumPaymentCents,
        nextPaymentDueDate,
      });
    }
  }

  // Mortgages
  const mortgageList = liabilities.mortgage;
  if (mortgageList) {
    for (const m of mortgageList) {
      if (m.account_id == null) continue;
      const aprPercent =
        m.interest_rate != null && m.interest_rate.percentage != null
          ? m.interest_rate.percentage
          : null;
      const minimumPaymentCents = toCentsOrNone(m.next_monthly_payment);
      const nextPaymentDueDate = m.next_payment_due_date ?? null;
      addIfNew({
        accountId: m.account_id,
        aprPercent,
        minimumPaymentCents,
        nextPaymentDueDate,
      });
    }
  }

  return result;
}
// FACTORY:END map-liabilities
```

## Diagnosis and fixes (with the output seen)

Test "gives null for missing and negative values" fails: a negative interest_rate_percentage (-1) is kept.
1. aprPercent must be null when missing, null OR negative, for credit, student and mortgage (use one local arrow). For credit, take the first aprs item whose apr_type is "purchase_apr", then apply that rule to its apr_percentage.

## Context

toCents is in the same file.

## Tests

packages/shared/src/plaid-map.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess: `array[i]` and `record[key]` are possibly undefined, so use `!` after you have checked.
