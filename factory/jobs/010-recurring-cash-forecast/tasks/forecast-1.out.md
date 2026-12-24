# implement forecast-1

target: packages/shared/src/forecast.ts
markers: day-number, day-date, cash-effect, name-of, median-cents, amount-fits

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and implement the six functions in the target file `packages/shared/src/forecast.ts`.

1. **dayNumber**: Calculate days from 1970-01-01 to the given date in UTC.
2. **dayDate**: Inverse of dayNumber - get YYYY-MM-DD date from days after 1970-01-01.
3. **cashEffect**: Determine what a transaction does to cash based on account type and category.
4. **nameOf**: Get the name a transaction is grouped by.
5. **medianCents**: Calculate median of a list of whole cents.
6. **amountFits**: Check if an amount is close enough to the median.

Let me implement each function:

### dayNumber
The days from 1970-01-01 to `date`, in UTC. "1970-01-01" is 0, "1970-01-02" is 1.

I need to parse the date string and calculate the difference in days. I can use `Date` in UTC mode.

```ts
export function dayNumber(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return Math.floor(d.getTime() / (1000 * 60 * 60 * 24));
}
```

Wait, let me verify: 1970-01-01 should be 0.
- new Date(Date.UTC(1970, 0, 1)).getTime() = 0
- 0 / (1000 * 60 * 60 * 24) = 0
- Math.floor(0) = 0 ✓

1970-01-02:
- new Date(Date.UTC(1970, 0, 2)).getTime() = 86400000
- 86400000 / 86400000 = 1 ✓

### dayDate
The inverse: the YYYY-MM-DD date (UTC) that is `day` days after 1970-01-01.

```ts
export function dayDate(day: number): string {
  const ms = day * 24 * 60 * 60 * 1000;
  const d = new Date(ms);
  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const date = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${date}`;
}
```

### cashEffect
What one transaction does to the user's cash, in signed cents.

Cases in order:
1. "loan" account: 0
2. "transfer" or "card_payment": 0
3. "loan_payment": amountCents if negative and account is not "credit", else 0
4. anything else: amountCents

Never returns -0.

```ts
export function cashEffect(
  accountType: Account["type"] | undefined,
  amountCents: number,
  category: Category | null,
): number {
  if (accountType === "loan") return 0;
  if (accountType === "transfer" || accountType === "card_payment") return 0;
  if (category === "loan_payment") {
    if (amountCents < 0 && accountType !== "credit") return amountCents;
    return 0;
  }
  return amountCents;
}
```

Wait, let me re-read case 3: "loan_payment": amountCents if it is negative and the account is not "credit", else 0.

So if category is "loan_payment":
- If amountCents is negative AND accountType is not "credit", return amountCents
- Otherwise return 0

That means:
- loan_payment with negative amount and checking account: return the negative amount
- loan_payment with negative amount and credit account: return 0
- loan_payment with positive amount: return 0

Let me verify my implementation handles this correctly:
```ts
if (category === "loan_payment") {
  if (amountCents < 0 && accountType !== "credit") return amountCents;
  return 0;
}
```

This looks correct.

### nameOf
The name a transaction is grouped by: cleanMerchant(merchant); if that is null, the words of cleanBankText(description) that contain no digit, joined by one space. Null if that is empty too.

```ts
function nameOf(tx: Transaction): string | null {
  const merchantName = cleanMerchant(tx.merchant);
  if (merchantName) return merchantName;
  
  const bankText = cleanBankText(tx.description);
  const words = bankText.split(/\s+/).filter(word => !/\d/.test(word));
  if (words.length === 0) return null;
  return words.join(' ');
}
```

### medianCents
The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the middle two. Does not change `values` (sort a copy, numerically).

```ts
function medianCents(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}
```

### amountFits
Whether a positive amount `a` is close enough to the positive median `m`:
- direction "in", or category in WIDE_CATEGORIES: 2a >= m and a <= 2m;
- any other bill, unlabeled (null) included: NARROW_DIVISOR * |a - m| <= m (within 5%).

```ts
function amountFits(a: number, m: number, direction: Direction, category: Category | null): boolean {
  if (direction === "in" || (category !== null && WIDE_CATEGORIES.includes(category))) {
    return 2 * a >= m && a <= 2 * m;
  }
  return NARROW_DIVISOR * Math.abs(a - m) <= m;
}
```

Now let me write all these functions.

### Tool write_function

```
{"marker":"day-number","code":"// FACTORY:BEGIN day-number\n/**\n * The days from 1970-01-01 to `date`, in UTC: \"1970-01-01\" is 0, \"1970-01-02\" is 1. `date` is a\n * real YYYY-MM-DD date (already validated).\n */\nexport function dayNumber(date: string): number {\n  const [year, month, day] = date.split('-').map(Number);\n  const d = new Date(Date.UTC(year, month - 1, day));\n  return Math.floor(d.getTime() / (1000 * 60 * 60 * 24));\n}\n// FACTORY:END day-number"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"day-date","code":"// FACTORY:BEGIN day-date\n/**\n * The inverse of dayNumber: the YYYY-MM-DD date (UTC) that is `day` days after 1970-01-01.\n */\nexport function dayDate(day: number): string {\n  const ms = day * 24 * 60 * 60 * 1000;\n  const d = new Date(ms);\n  const year = d.getUTCFullYear();\n  const month = String(d.getUTCMonth() + 1).padStart(2, '0');\n  const date = String(d.getUTCDate()).padStart(2, '0');\n  return `${year}-${month}-${date}`;\n}\n// FACTORY:END day-date"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"cash-effect","code":"// FACTORY:BEGIN cash-effect\n/**\n * What one transaction does to the user's cash, in signed cents. `accountType` is the type of its\n * account (undefined if unknown); `category` is its label or null. Cases, in order:\n * 1. a \"loan\" account: 0 (loan interest is covered by the loan payment);\n * 2. \"transfer\" or \"card_payment\": 0;\n * 3. \"loan_payment\": amountCents if it is negative and the account is not \"credit\", else 0;\n * 4. anything else, unlabeled and unknown accounts included: amountCents. A card purchase counts on\n *    its own date.\n * Never returns -0.\n */\nexport function cashEffect(\n  accountType: Account[\"type\"] | undefined,\n  amountCents: number,\n  category: Category | null,\n): number {\n  if (accountType === \"loan\") return 0;\n  if (accountType === \"transfer\" || accountType === \"card_payment\") return 0;\n  if (category === \"loan_payment\") {\n    if (amountCents < 0 && accountType !== \"credit\") return amountCents;\n    return 0;\n  }\n  return amountCents;\n}\n// FACTORY:END cash-effect"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"name-of","code":"// FACTORY:BEGIN name-of\n/**\n * The name a transaction is grouped by: cleanMerchant(merchant); if that is null, the words of\n * cleanBankText(description) that contain no digit, joined by one space (\"AUTO LOAN PAYMENT 0405\"\n * gives \"AUTO LOAN PAYMENT\"). Null if that is empty too.\n */\nfunction nameOf(tx: Transaction): string | null {\n  const merchantName = cleanMerchant(tx.merchant);\n  if (merchantName) return merchantName;\n\n  const bankText = cleanBankText(tx.description);\n  const words = bankText.split(/\\s+/).filter(word => !/\\d/.test(word));\n  if (words.length === 0) return null;\n  return words.join(' ');\n}\n// FACTORY:END name-of"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"median-cents","code":"// FACTORY:BEGIN median-cents\n/**\n * The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the\n * middle two. Does not change `values` (sort a copy, numerically).\n */\nfunction medianCents(values: number[]): number {\n  const sorted = [...values].sort((a, b) => a - b);\n  const mid = Math.floor(sorted.length / 2);\n  if (sorted.length % 2 === 1) {\n    return sorted[mid];\n  }\n  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);\n}\n// FACTORY:END median-cents"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"amount-fits","code":"// FACTORY:BEGIN amount-fits\n/**\n * Whether a positive amount `a` is close enough to the positive median `m`:\n * - direction \"in\", or category in WIDE_CATEGORIES: 2a >= m and a <= 2m;\n * - any other bill, unlabeled (null) included: NARROW_DIVISOR * |a - m| <= m (within 5%).\n */\nfunction amountFits(a: number, m: number, direction: Direction, category: Category | null): boolean {\n  if (direction === \"in\" || (category !== null && WIDE_CATEGORIES.includes(category))) {\n    return 2 * a >= m && a <= 2 * m;\n  }\n  return NARROW_DIVISOR * Math.abs(a - m) <= m;\n}\n// FACTORY:END amount-fits"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code. Let me rewrite each function without the comment lines.

### Tool write_function

```
{"marker":"day-number","code":"/**\n * The days from 1970-01-01 to `date`, in UTC: \"1970-01-01\" is 0, \"1970-01-02\" is 1. `date` is a\n * real YYYY-MM-DD date (already validated).\n */\nexport function dayNumber(date: string): number {\n  const [year, month, day] = date.split('-').map(Number);\n  const d = new Date(Date.UTC(year, month - 1, day));\n  return Math.floor(d.getTime() / (1000 * 60 * 60 * 24));\n}"}
```

→

```
OK: wrote 9 lines between the day-number markers; still to write: day-date, cash-effect, name-of, median-cents, amount-fits
```

### Tool write_function

```
{"marker":"day-date","code":"/**\n * The inverse of dayNumber: the YYYY-MM-DD date (UTC) that is `day` days after 1970-01-01.\n */\nexport function dayDate(day: number): string {\n  const ms = day * 24 * 60 * 60 * 1000;\n  const d = new Date(ms);\n  const year = d.getUTCFullYear();\n  const month = String(d.getUTCMonth() + 1).padStart(2, '0');\n  const date = String(d.getUTCDate()).padStart(2, '0');\n  return `${year}-${month}-${date}`;\n}"}
```

→

```
OK: wrote 11 lines between the day-date markers; still to write: cash-effect, name-of, median-cents, amount-fits
```

### Tool write_function

```
{"marker":"cash-effect","code":"/**\n * What one transaction does to the user's cash, in signed cents. `accountType` is the type of its\n * account (undefined if unknown); `category` is its label or null. Cases, in order:\n * 1. a \"loan\" account: 0 (loan interest is covered by the loan payment);\n * 2. \"transfer\" or \"card_payment\": 0;\n * 3. \"loan_payment\": amountCents if it is negative and the account is not \"credit\", else 0;\n * 4. anything else, unlabeled and unknown accounts included: amountCents. A card purchase counts on\n *    its own date.\n * Never returns -0.\n */\nexport function cashEffect(\n  accountType: Account[\"type\"] | undefined,\n  amountCents: number,\n  category: Category | null,\n): number {\n  if (accountType === \"loan\") return 0;\n  if (accountType === \"transfer\" || accountType === \"card_payment\") return 0;\n  if (category === \"loan_payment\") {\n    if (amountCents < 0 && accountType !== \"credit\") return amountCents;\n    return 0;\n  }\n  return amountCents;\n}"}
```

→

```
OK: wrote 23 lines between the cash-effect markers; still to write: name-of, median-cents, amount-fits
```

### Tool write_function

```
{"marker":"name-of","code":"/**\n * The name a transaction is grouped by: cleanMerchant(merchant); if that is null, the words of\n * cleanBankText(description) that contain no digit, joined by one space (\"AUTO LOAN PAYMENT 0405\"\n * gives \"AUTO LOAN PAYMENT\"). Null if that is empty too.\n */\nfunction nameOf(tx: Transaction): string | null {\n  const merchantName = cleanMerchant(tx.merchant);\n  if (merchantName) return merchantName;\n\n  const bankText = cleanBankText(tx.description);\n  const words = bankText.split(/\\s+/).filter(word => !/\\d/.test(word));\n  if (words.length === 0) return null;\n  return words.join(' ');\n}"}
```

→

```
OK: wrote 14 lines between the name-of markers; still to write: median-cents, amount-fits
```

### Tool write_function

```
{"marker":"median-cents","code":"/**\n * The median of a non-empty list of whole cents. For an even count, Math.round of the mean of the\n * middle two. Does not change `values` (sort a copy, numerically).\n */\nfunction medianCents(values: number[]): number {\n  const sorted = [...values].sort((a, b) => a - b);\n  const mid = Math.floor(sorted.length / 2);\n  if (sorted.length % 2 === 1) {\n    return sorted[mid];\n  }\n  return Math.round((sorted[mid - 1] + sorted[mid]) / 2);\n}"}
```

→

```
OK: wrote 12 lines between the median-cents markers; still to write: amount-fits
```

### Tool write_function

```
{"marker":"amount-fits","code":"/**\n * Whether a positive amount `a` is close enough to the positive median `m`:\n * - direction \"in\", or category in WIDE_CATEGORIES: 2a >= m and a <= 2m;\n * - any other bill, unlabeled (null) included: NARROW_DIVISOR * |a - m| <= m (within 5%).\n */\nfunction amountFits(a: number, m: number, direction: Direction, category: Category | null): boolean {\n  if (direction === \"in\" || (category !== null && WIDE_CATEGORIES.includes(category))) {\n    return 2 * a >= m && a <= 2 * m;\n  }\n  return NARROW_DIVISOR * Math.abs(a - m) <= m;\n}"}
```

→

```
OK: wrote 11 lines between the amount-fits markers; all functions written
```

## Stopped: every marker written
