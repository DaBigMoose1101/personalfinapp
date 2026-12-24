# patch plaid-map.patch-1

target: packages/shared/src/plaid-map.ts
markers: map-liabilities

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `mapLiabilities` function in `packages/shared/src/plaid-map.ts`.

The diagnosis says:
- Test "gives null for missing and negative values" fails because a negative `interest_rate_percentage` (-1) is kept.
- Fix: `aprPercent` must be null when missing, null, OR negative, for credit, student, and mortgage.
- For credit, take the first `aprs` item whose `apr_type` is "purchase_apr", then apply that rule to its `apr_percentage`.
- Use one local arrow function for this rule.

Looking at the current code:
1. For credit cards: `aprPercent` is set from `a.apr_percentage` without checking if it's negative.
2. For student loans: `aprPercent` is set from `s.interest_rate_percentage` without checking if it's negative.
3. For mortgages: `aprPercent` is set from `m.interest_rate.percentage` without checking if it's negative.

I need to create a local helper (arrow function) that takes a value and returns null if it's missing, null, or negative, otherwise returns the value. Then use it for all three cases.

Let's write the fixed function:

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

  // Local helper for aprPercent: null if missing, null, or negative
  const toAprPercentOrNone = (val: number | null | undefined): number | null => {
    if (val == null || val < 0) return null;
    return val;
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
            aprPercent = toAprPercentOrNone(a.apr_percentage);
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
      const aprPercent = toAprPercentOrNone(s.interest_rate_percentage);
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
      const aprPercent = toAprPercentOrNone(m.interest_rate?.percentage);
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

Wait, looking at the original mortgage code:
```ts
      const aprPercent =
        m.interest_rate != null && m.interest_rate.percentage != null
          ? m.interest_rate.percentage
          : null;
```
The diagnosis says to use one local arrow for the rule. I can just pass `m.interest_rate?.percentage` to `toAprPercentOrNone`, or keep the original null check and pass the value. The constraint says "Keep the rest of each implementation as it is." So I should probably keep the structure but apply the helper. Actually, using optional chaining `m.interest_rate?.percentage` is fine, or I can just pass `m.interest_rate.percentage` inside the ternary.

Let's stick closely to the original for mortgages:
```ts
      const aprPercent = m.interest_rate != null && m.interest_rate.percentage != null
        ? toAprPercentOrNone(m.interest_rate.percentage)
        : null;
```
Or simpler: `toAprPercentOrNone(m.interest_rate?.percentage)`

The diagnosis says: "For credit, take the first aprs item whose apr_type is "purchase_apr", then apply that rule to its apr_percentage."
This matches my change for credit.

Let's verify the types. `toAprPercentOrNone` takes `number | null | undefined` and returns `number | null`. That's correct.

One minor thing: the original student loan code:
```ts
      const aprPercent = s.interest_rate_percentage != null ? s.interest_rate_percentage : null;
```
I'll change it to `toAprPercentOrNone(s.interest_rate_percentage)`.

The original mortgage code:
```ts
      const aprPercent =
        m.interest_rate != null && m.interest_rate.percentage != null
          ? m.interest_rate.percentage
          : null;
```
I'll change it to `toAprPercentOrNone(m.interest_rate?.percentage)`.

Actually, to be safe with strict TypeScript and `noUncheckedIndexedAccess`, `m.interest_rate?.percentage` might be `number | undefined`. That's fine since the helper accepts `undefined`.

Wait, let's look at the exact wording: "A missing, null or negative number gives null (cents are toCents of the amount); a missing or null date gives null. aprPercent is the percentage as Plaid sends it (22.99 stays 22.99)."

So the helper should just return the number if it's >= 0, else null.

Let's construct the full function carefully.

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

  const addIfNew = (entry:

### Tool write_function

```
{"marker":"map-liabilities","code":"// FACTORY:BEGIN map-liabilities\n/**\n * The debts in /liabilities/get as Liability[], in the order credit, student, mortgage. A null or\n * missing list is empty. An entry with a null account_id is skipped. The first entry per account_id\n * wins (across all three lists).\n * - credit: aprPercent is apr_percentage of the first aprs item whose apr_type is \"purchase_apr\";\n *   minimumPaymentCents from minimum_payment_amount.\n * - student: aprPercent from interest_rate_percentage; minimumPaymentCents from minimum_payment_amount.\n * - mortgage: aprPercent from interest_rate.percentage; minimumPaymentCents from next_monthly_payment.\n * All use next_payment_due_date for nextPaymentDueDate. A missing, null or negative number gives\n * null (cents are toCents of the amount); a missing or null date gives null. aprPercent is the\n * percentage as Plaid sends it (22.99 stays 22.99).\n */\nexport function mapLiabilities(liabilities: PlaidLiabilities): Liability[] {\n  const seen = new Set<string>();\n  const result: Liability[] = [];\n\n  const addIfNew = (entry: Liability): boolean => {\n    if (seen.has(entry.accountId)) {\n      return false;\n    }\n    seen.add(entry.accountId);\n    result.push(entry);\n    return true;\n  };\n\n  const toCentsOrNone = (val: number | null | undefined): number | null => {\n    if (val == null || val < 0) return null;\n    return toCents(val);\n  };\n\n  // Local helper for aprPercent: null when missing, null, or negative\n  const toAprPercentOrNone = (val: number | null | undefined): number | null => {\n    if (val == null || val < 0) return null;\n    return val;\n  };\n\n  // Credit cards\n  const creditList = liabilities.credit;\n  if (creditList) {\n    for (const c of creditList) {\n      if (c.account_id == null) continue;\n      // aprPercent: first aprs item with apr_type \"purchase_apr\"\n      let aprPercent: number | null = null;\n      if (c.aprs) {\n        for (const a of c.aprs) {\n          if (a.apr_type === \"purchase_apr\" && a.apr_percentage != null) {\n            aprPercent = toAprPercentOrNone(a.apr_percentage);\n            break;\n          }\n        }\n      }\n      const minimumPaymentCents = toCentsOrNone(c.minimum_payment_amount);\n      const nextPaymentDueDate = c.next_payment_due_date ?? null;\n      addIfNew({\n        accountId: c.account_id,\n        aprPercent,\n        minimumPaymentCents,\n        nextPaymentDueDate,\n      });\n    }\n  }\n\n  // Student loans\n  const studentList = liabilities.student;\n  if (studentList) {\n    for (const s of studentList) {\n      if (s.account_id == null) continue;\n      const aprPercent = toAprPercentOrNone(s.interest_rate_percentage);\n      const minimumPaymentCents = toCentsOrNone(s.minimum_payment_amount);\n      const nextPaymentDueDate = s.next_payment_due_date ?? null;\n      addIfNew({\n        accountId: s.account_id,\n        aprPercent,\n        minimumPaymentCents,\n        nextPaymentDueDate,\n      });\n    }\n  }\n\n  // Mortgages\n  const mortgageList = liabilities.mortgage;\n  if (mortgageList) {\n    for (const m of mortgageList) {\n      if (m.account_id == null) continue;\n      const aprPercent = toAprPercentOrNone(m.interest_rate?.percentage);\n      const minimumPaymentCents = toCentsOrNone(m.next_monthly_payment);\n      const nextPaymentDueDate = m.next_payment_due_date ?? null;\n      addIfNew({\n        accountId: m.account_id,\n        aprPercent,\n        minimumPaymentCents,\n        nextPaymentDueDate,\n      });\n    }\n  }\n\n  return result;\n}\n// FACTORY:END map-liabilities"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

The tool requires me to not include the FACTORY marker lines in the code I pass to `write_function`. I'll remove them and pass just the function body.

### Tool write_function

```
{"marker":"map-liabilities","code":"/**\n * The debts in /liabilities/get as Liability[], in the order credit, student, mortgage. A null or\n * missing list is empty. An entry with a null account_id is skipped. The first entry per account_id\n * wins (across all three lists).\n * - credit: aprPercent is apr_percentage of the first aprs item whose apr_type is \"purchase_apr\";\n *   minimumPaymentCents from minimum_payment_amount.\n * - student: aprPercent from interest_rate_percentage; minimumPaymentCents from minimum_payment_amount.\n * - mortgage: aprPercent from interest_rate.percentage; minimumPaymentCents from next_monthly_payment.\n * All use next_payment_due_date for nextPaymentDueDate. A missing, null or negative number gives\n * null (cents are toCents of the amount); a missing or null date gives null. aprPercent is the\n * percentage as Plaid sends it (22.99 stays 22.99).\n */\nexport function mapLiabilities(liabilities: PlaidLiabilities): Liability[] {\n  const seen = new Set<string>();\n  const result: Liability[] = [];\n\n  const addIfNew = (entry: Liability): boolean => {\n    if (seen.has(entry.accountId)) {\n      return false;\n    }\n    seen.add(entry.accountId);\n    result.push(entry);\n    return true;\n  };\n\n  const toCentsOrNone = (val: number | null | undefined): number | null => {\n    if (val == null || val < 0) return null;\n    return toCents(val);\n  };\n\n  // Local helper for aprPercent: null when missing, null, or negative\n  const toAprPercentOrNone = (val: number | null | undefined): number | null => {\n    if (val == null || val < 0) return null;\n    return val;\n  };\n\n  // Credit cards\n  const creditList = liabilities.credit;\n  if (creditList) {\n    for (const c of creditList) {\n      if (c.account_id == null) continue;\n      // aprPercent: first aprs item with apr_type \"purchase_apr\"\n      let aprPercent: number | null = null;\n      if (c.aprs) {\n        for (const a of c.aprs) {\n          if (a.apr_type === \"purchase_apr\" && a.apr_percentage != null) {\n            aprPercent = toAprPercentOrNone(a.apr_percentage);\n            break;\n          }\n        }\n      }\n      const minimumPaymentCents = toCentsOrNone(c.minimum_payment_amount);\n      const nextPaymentDueDate = c.next_payment_due_date ?? null;\n      addIfNew({\n        accountId: c.account_id,\n        aprPercent,\n        minimumPaymentCents,\n        nextPaymentDueDate,\n      });\n    }\n  }\n\n  // Student loans\n  const studentList = liabilities.student;\n  if (studentList) {\n    for (const s of studentList) {\n      if (s.account_id == null) continue;\n      const aprPercent = toAprPercentOrNone(s.interest_rate_percentage);\n      const minimumPaymentCents = toCentsOrNone(s.minimum_payment_amount);\n      const nextPaymentDueDate = s.next_payment_due_date ?? null;\n      addIfNew({\n        accountId: s.account_id,\n        aprPercent,\n        minimumPaymentCents,\n        nextPaymentDueDate,\n      });\n    }\n  }\n\n  // Mortgages\n  const mortgageList = liabilities.mortgage;\n  if (mortgageList) {\n    for (const m of mortgageList) {\n      if (m.account_id == null) continue;\n      const aprPercent = toAprPercentOrNone(m.interest_rate?.percentage);\n      const minimumPaymentCents = toCentsOrNone(m.next_monthly_payment);\n      const nextPaymentDueDate = m.next_payment_due_date ?? null;\n      addIfNew({\n        accountId: m.account_id,\n        aprPercent,\n        minimumPaymentCents,\n        nextPaymentDueDate,\n      });\n    }\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 98 lines between the map-liabilities markers; all functions written
```

## Stopped: every marker written
