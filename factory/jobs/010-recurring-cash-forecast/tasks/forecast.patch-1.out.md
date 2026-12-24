# patch forecast.patch-1

target: packages/shared/src/forecast.ts
markers: day-number, cash-effect, median-cents, group-by-name, match-cadence, days-of-month

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief and understand what needs to be fixed:

1. **cash-effect**: 
   - "transfer" and "card_payment" are values of `category`, not of `accountType`. So the check should be against `category`, not `accountType`.
   - Never return -0: use `amountCents || 0` to avoid returning negative zero.

2. **group-by-name**:
   - The Map is keyed by a new `[name, direction]` array each time, so equal keys never match. Need to use a string key like `direction + "\n" + name`.

3. **day-number, median-cents, group-by-name, match-cadence, days-of-month**:
   - Fix type errors with `!` due to `noUncheckedIndexedAccess` in tsconfig.

Let me look at the current implementations and apply the fixes:

### cash-effect fix:
The current code checks `accountType === "transfer" || accountType === "card_payment"`, but according to the fix, these are category values, not account types. So I need to change this to check `category === "transfer" || category === "card_payment"`.

Also, need to ensure we never return -0. The instruction says to use `amountCents || 0` whenever the result would be zero.

Let me trace through the logic:
1. If accountType is "loan", return 0 → should be `0` (not -0)
2. If category is "transfer" or "card_payment", return 0 → should be `0`
3. If category is "loan_payment":
   - If amountCents < 0 and accountType !== "credit", return amountCents
   - Otherwise return 0 → should be `0`
4. Otherwise return amountCents → should be `amountCents || 0` to avoid -0

Wait, let me re-read the fix instructions more carefully:

"cash-effect: "transfer" and "card_payment" are values of `category`, not of `accountType`. Also never return -0 (amountCents may be -0): return 0 whenever the result would be zero (`amountCents || 0`)."

So the fix is:
- Change the check from `accountType === "transfer" || accountType === "card_payment"` to `category === "transfer" || category === "card_payment"`
- Use `amountCents || 0` to avoid -0

But wait, I need to be careful. The `||` operator will also convert 0 to 0, which is fine. But it will also convert other falsy values... Actually, for money in cents, the only falsy value is 0. So `amountCents || 0` will return 0 if amountCents is 0 or -0, and will return amountCents otherwise. This is correct.

Actually, looking at the code more carefully, the return statements that return 0 should just return `0` (which is not -0). The only place where we need to worry about -0 is when returning `amountCents` directly.

Let me think about this more carefully:
- `return 0` is fine, it's always positive zero.
- `return amountCents` could return -0 if amountCents is -0.
- So I should use `return amountCents || 0` only in the final return statement.

Actually, wait. Let me re-read: "return 0 whenever the result would be zero (`amountCents || 0`)". This suggests using `amountCents || 0` in the places where we return amountCents.

Let me look at the code again:
```ts
export function cashEffect(
  accountType: Account["type"] | undefined,
  amountCents: number,
  category: Category | null,
): number {
  if (accountType === "loan") return 0;
  if (accountType === "transfer" || accountType === "card_payment") return 0;  // This should check category
  if (category === "loan_payment") {
    if (amountCents < 0 && accountType !== "credit") return amountCents;
    return 0;
  }
  return amountCents;  // This should be amountCents || 0
}
```

So the fixes are:
1. Change `accountType === "transfer" || accountType === "card_payment"` to `category === "transfer" || category === "card_payment"`
2. Change the final `return amountCents` to `return amountCents || 0`

But wait, what about `return amountCents` in the loan_payment case? If amountCents is negative and accountType is not "credit", we return amountCents. This could be -0 if amountCents is -0. But the condition is `amountCents < 0`, and -0 is not less than 0, so this case won't trigger for -0. So we're fine.

Actually, let me double-check: in JavaScript, `-0 < 0` is `false`. So if amountCents is -0, the condition `amountCents < 0` is false, and we won't return amountCents. We'll return 0 instead. So we're fine.

### group-by-name fix:
The issue is that the Map is keyed by `[name, direction]`, which is a new array each time. In JavaScript, arrays are compared by reference, not by value, so `[name, direction] === [name, direction]` is always false.

The fix is to use a string key like `direction + "\n" + name`.

Let me look at the current code:
```ts
const map = new Map<[string, Direction], {
  items: { tx: Transaction; effect: number; category: Category | null }[];
}>();

for (const tx of data.transactions) {
  // ...
  const key: [string, Direction] = [name, direction];

  if (!map.has(key)) {
    map.set(key, { items: [] });
  }
  map.get(key)!.items.push({ tx, effect, category });
}
```

The fix is to use a string key and store name and direction in the value. Let me think about the structure:

```ts
const map = new Map<string, {
  name: string;
  direction: Direction;
  items: { tx: Transaction; effect: number; category: Category | null }[];
}>();

for (const tx of data.transactions) {
  // ...
  const key = direction + "\n" + name;

  if (!map.has(key)) {
    map.set(key, { name, direction, items: [] });
  }
  map.get(key)!.items.push({ tx, effect, category });
}

const result: NameGroup[] = [];

for (const [key, { name, direction, items }] of map.entries()) {
  // ...
}
```

### day-number, median-cents, group-by-name, match-cadence, days-of-month fix:
The issue is with `noUncheckedIndexedAccess`. This means that accessing an array element or record entry may return `undefined`. We need to use `!` where we're sure the value exists.

Let me look at each function:

**day-number**:
```ts
const [year, month, day] = date.split('-').map(Number);
```
`date.split('-')` returns `string[]`, and `date.split('-')[0]` is `string | undefined` due to `noUncheckedIndexedAccess`. But we're using destructuring, which should be fine... Actually, no. With `noUncheckedIndexedAccess`, the type of `date.split('-')` is `string[] | undefined`... wait, no. `split` returns `string[]`, not `string[] | undefined`. But the elements of the array are `string | undefined`.

Actually, let me think again. With `noUncheckedIndexedAccess`, when you access an array element like `arr[0]`, the type is `T | undefined`. But when you destructure, like `[a, b, c] = arr`, TypeScript knows that if the array has at least 3 elements, then a, b, c are all `T`. But if the array might have fewer than 3 elements, TypeScript might still complain.

Wait, `date.split('-')` will always return an array with at least 1 element (the original string if there's no '-'). But the problem is that TypeScript doesn't know that the array has exactly 3 elements.

Actually, looking at the error message: "tsc: day-number, median-cents, group-by-name (data.labels[tx.id] possibly undefined), match-cadence, days-of-month: "possibly undefined" errors".

So the error is specifically about `data.labels[tx.id]` being possibly undefined in group-by-name. Let me focus on that.

In group-by-name:
```ts
const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;
```

The issue is that `data.labels[tx.id]` is possibly undefined, even though we check `Object.hasOwn(data.labels, tx.id)`. We need to use `!` to assert that it's not

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts"}
```

→

```
    1  // Recurring income and bills found in the transactions, and a cash forecast built on them. Pure:
    2  // nothing is stored, nothing reads the clock, and no input is changed. Money is integer cents and
    3  // never -0. Only types from schemas, so the web bundle has no zod.
    4  import { cleanBankText } from "./bank-text.ts";
    5  import { cleanMerchant } from "./labels.ts";
    6  import { formatCents } from "./money.ts";
    7  import type { DataSet } from "./reports.ts";
    8  import type { Account, Category, Transaction } from "./schemas.ts";
    9  
   10  export type Cadence = "week" | "two-weeks" | "half-month" | "month";
   11  export type Direction = "in" | "out";
   12  export type Recurring = {
   13    /** Bank text, cleaned. */
   14    name: string;
   15    direction: Direction;
   16    category: Category | null;
   17    every: Cadence;
   18    /** Always positive; the usual amount. */
   19    amountCents: number;
   20    /** The amounts used are not all equal. */
   21    varies: boolean;
   22    lastDate: string;
   23    /** Always after asOf. */
   24    nextDate: string;
   25  };
   26  /** Totals from the start through `date`. */
   27  export type ForecastPoint = {
   28    days: number;
   29    date: string;
   30    inCents: number;
   31    billsCents: number;
   32    otherCents: number;
   33    balanceCents: number;
   34  };
   35  export type ExpectedItem = { date: string; name: string; direction: Direction; amountCents: number };
   36  export type Forecast = {
   37    startCents: number;
   38    /** Days 30, 60, 90. */
   39    points: ForecastPoint[];
   40    lowest: { date: string; balanceCents: number };
   41    /** The first 30 days. */
   42    upcoming: ExpectedItem[];
   43    assumptions: string[];
   44  };
   45  export type CashForecast = {
   46    asOf: string | null;
   47    recurring: Recurring[];
   48    unavailable: "no-cash-account" | "short-history" | null;
   49    /** Null exactly when `unavailable` is set. */
   50    forecast: Forecast | null;
   51  };
   52  
   53  /** What is needed to work out when an item is next expected. `days` are days of the month. */
   54  export type Schedule = { every: Cadence; days: number[]; lastDate: string };
   55  /** A recurring item with its days of the month and the ids of every transaction of its group. */
   56  export type DetectedItem = Recurring & { days: number[]; ids: string[] };
   57  /** The transactions of one name on one date, as a positive sum. */
   58  export type Occurrence = { date: string; amountCents: number };
   59  /** The transactions with one name and direction. `occurrences` are the newest ones, oldest first. */
   60  export type NameGroup = {
   61    name: string;
   62    direction: Direction;
   63    category: Category | null;
   64    ids: string[];
   65    occurrences: Occurrence[];
   66  };
   67  
   68  /** How many of a group's newest occurrences are looked at. */
   69  const MAX_OCCURRENCES = 6;
   70  /** Income and these bills may vary from half to double the median. */
   71  const WIDE_CATEGORIES: readonly string[] = ["housing", "utilities", "insurance", "subscriptions", "loan_payment"];
   72  /** Any other bill may differ from the median by 1/20th (5%). */
   73  const NARROW_DIVISOR = 20;
   74  /** In this order; the first that matches wins. `minGap` to `maxGap` are days between neighbors. */
   75  const CADENCES: readonly { every: Cadence; minimum: number; minGap: number; maxGap: number }[] = [
   76    { every: "week", minimum: 4, minGap: 6, maxGap: 8 },
   77    { every: "two-weeks", minimum: 4, minGap: 13, maxGap: 15 },
   78    { every: "half-month", minimum: 4, minGap: 11, maxGap: 19 },
   79    { every: "month", minimum: 3, minGap: 25, maxGap: 36 },
   80  ];
   81  /** An item has ended once asOf is more than this many days past its first scheduled date. */
   82  const GRACE_DAYS: Record<Cadence, number> = { week: 3, "two-weeks": 5, "half-month":
```

## Turn 2 (tool_calls)

### Thinking

Let me read more of the file to understand the types better, especially the DataSet type.

### Tool read_file

```
{"path":"packages/shared/src/forecast.ts","start_line":400}
```

→

```
  400      for (let day = lastDay + 14; day <= untilDay; day += 14) {
  401        result.push(dayDate(day));
  402      }
  403    } else {
  404      // month or half-month
  405      const minDays = MIN_DAYS_AFTER_LAST[every];
  406      const startDay = lastDay + minDays;
  407  
  408      // Parse lastDate to get year and month
  409      const [lastYear, lastMonth] = lastDate.split('-').map(Number);
  410  
  411      let year = lastYear;
  412      let month = lastMonth + 1;
  413  
  414      while (true) {
  415        // Check if the first day of this month is beyond until
  416        const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));
  417        const firstOfMonthNum = Math.floor(firstOfMonthDay.getTime() / (1000 * 60 * 60 * 24));
  418        if (firstOfMonthNum > untilDay) break;
  419  
  420        const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  421  
  422        // Use a Set to deduplicate dates where two days land on the same date
  423        const seenInMonth = new Set<string>();
  424        for (const d of days) {
  425          const effectiveDay = Math.min(d, lastDayOfMonth);
  426          const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));
  427          const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));
  428  
  429          if (candidateNum >= startDay && candidateNum <= untilDay) {
  430            const dateStr = dayDate(candidateNum);
  431            if (!seenInMonth.has(dateStr)) {
  432              seenInMonth.add(dateStr);
  433              result.push(dateStr);
  434            }
  435          }
  436        }
  437  
  438        month++;
  439        if (month > 12) {
  440          month = 1;
  441          year++;
  442        }
  443      }
  444    }
  445  
  446    return result;
  447  }
  448  // FACTORY:END scheduled-dates
  449  
  450  // FACTORY:BEGIN recurring-dates
  451  /**
  452   * The expected dates d with asOf < d <= until, ascending, with no duplicates. They are the
  453   * scheduledDates, except that a FIRST scheduled date on or before asOf is late: it moves to the day
  454   * after asOf, and later dates stay on schedule (those not after asOf are dropped). Empty if `until`
  455   * is not after asOf.
  456   * Example: "week", lastDate 2026-03-01, asOf 2026-03-10, until 2026-03-22 gives
  457   * ["2026-03-11", "2026-03-15", "2026-03-22"].
  458   */
  459  export function recurringDates(item: Schedule, asOf: string, until: string): string[] {
  460    if (until <= asOf) return [];
  461  
  462    const scheduled = scheduledDates(item, until);
  463    if (scheduled.length === 0) return [];
  464  
  465    // If the first scheduled date is on or before asOf, it's late and moves to the day after asOf
  466    if (scheduled[0] <= asOf) {
  467      const adjusted = [dayDate(dayNumber(asOf) + 1), ...scheduled.slice(1)];
  468      // Filter to dates > asOf
  469      return adjusted.filter(d => d > asOf);
  470    }
  471  
  472    // First scheduled date is after asOf, just filter
  473    return scheduled.filter(d => d > asOf);
  474  }
  475  // FACTORY:END recurring-dates
  476  
  477  // FACTORY:BEGIN recurring-from
  478  /**
  479   * The recurring item a group makes, or null.
  480   * 1. m = medianCents of the amounts of all its occurrences; an occurrence fits if
  481   *    amountFits(amount, m, direction, category).
  482   * 2. If two or more don't fit: null.
  483   * 3. Try matchCadence on the dates of ALL occurrences, with fitting = the number that fit. If none
  484   *    matches and exactly one didn't fit, try again on the fitting occurrences only. If still none: null.
  485   * 4. amountCents = medianCents of the fitting amounts (of all fitting occurrences); varies = those
  486   *    fitting amounts are not all equal; lastDate = the newest date of the occurrences the cadence
  487   *    matched on; days = daysOfMonth(every, the dates it matched 
```

## Turn 3 (tool_calls)

### Thinking

Let me look at the DataSet type to understand the structure better.

### Tool grep

```
{"pattern":"export type DataSet","path":"packages/shared/src"}
```

→

```
packages/shared/src/reports.ts:13: export type DataSet = { accounts: Account[]; transactions: Transaction[]; labels: Record<string, Label> };
```

## Turn 4 (tool_calls)

### Thinking

Now let me check the Label type to understand the structure.

### Tool grep

```
{"pattern":"export type Label","path":"packages/shared/src"}
```

→

```
packages/shared/src/agent-inputs.ts:96: export type LabelTransactionsInput = z.output<typeof labelTransactionsInput>;
packages/shared/src/labels.ts:16: export type LabelSources = {
packages/shared/src/schemas.ts:75: export type Label = z.infer<typeof labelSchema>;
```

## Turn 5 (tool_calls)

### Thinking

Let me check the schemas file to understand the Label type.

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts","start_line":70,"end_line":90}
```

→

```
   70  
   71  export const labelSchema = z.strictObject({
   72    category: categorySchema,
   73    setBy: z.enum(["user", "agent"]),
   74  });
   75  export type Label = z.infer<typeof labelSchema>;
   76  
   77  export const accountsSchema = z
   78    .array(accountSchema)
   79    .refine((items) => new Set(items.map((item) => item.id)).size === items.length);
   80  
   81  export const liabilitiesSchema = z
   82    .array(liabilitySchema)
   83    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);
   84  
   85  /** Transaction id to label. */
   86  export const labelsSchema = z.record(id, labelSchema);
   87  
   88  /** Merchant to category. */
   89  export const rulesSchema = z.record(z.string().min(1), categorySchema);
   90  
[lines 70-90 of 201]
```

## Turn 6 (tool_calls)

### Thinking

Now I understand the types. Let me also check the Account type to see what types are available.

### Tool grep

```
{"pattern":"export const accountSchema","path":"packages/shared/src"}
```

→

```
packages/shared/src/schemas.ts:38: export const accountSchema = z.strictObject({
```

## Turn 7 (tool_calls)

### Thinking

Let me read the accountSchema to understand the Account type.

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts","start_line":38,"end_line":55}
```

→

```
   38  export const accountSchema = z.strictObject({
   39    id,
   40    name: z.string().min(1),
   41    institution: z.string().min(1),
   42    type: z.enum(["checking", "savings", "credit", "loan"]),
   43    balanceCents: cents,
   44    creditLimitCents: cents.min(0).nullable(),
   45  });
   46  export type Account = z.infer<typeof accountSchema>;
   47  
   48  export const liabilitySchema = z.strictObject({
   49    accountId: id,
   50    /** 22.99 means 22.99%. */
   51    aprPercent: z.number().min(0).nullable(),
   52    minimumPaymentCents: cents.min(0).nullable(),
   53    nextPaymentDueDate: date.nullable(),
   54  });
   55  export type Liability = z.infer<typeof liabilitySchema>;
[lines 38-55 of 201]
```

## Turn 8 (tool_calls)

### Thinking

Good. Now I understand the types. Let me now apply the fixes:

1. **cash-effect**: 
   - Change `accountType === "transfer" || accountType === "card_payment"` to `category === "transfer" || category === "card_payment"`
   - Change the final `return amountCents` to `return amountCents || 0` to avoid -0

2. **group-by-name**:
   - Change the Map key from `[string, Direction]` array to a string key like `direction + "\n" + name`
   - Store name and direction in the value instead of the key

3. **day-number, median-cents, group-by-name, match-cadence, days-of-month**:
   - Add `!` where needed to fix type errors with `noUncheckedIndexedAccess`

Let me now write the corrected functions.

For **cash-effect**:
```ts
export function cashEffect(
  accountType: Account["type"] | undefined,
  amountCents: number,
  category: Category | null,
): number {
  if (accountType === "loan") return 0;
  if (category === "transfer" || category === "card_payment") return 0;
  if (category === "loan_payment") {
    if (amountCents < 0 && accountType !== "credit") return amountCents;
    return 0;
  }
  return amountCents || 0;
}
```

Wait, I need to think about the -0 case more carefully. The instruction says "return 0 whenever the result would be zero (`amountCents || 0`)". 

Looking at the code:
- `return 0` is fine, it's always positive zero.
- `return amountCents` in the loan_payment case: if amountCents is -0, then `amountCents < 0` is false (because -0 is not less than 0), so we won't return amountCents. We'll return 0 instead. So this is fine.
- The final `return amountCents`: this could return -0 if amountCents is -0. So we need `return amountCents || 0`.

For **group-by-name**:
```ts
function groupByName(data: DataSet): NameGroup[] {
  const map = new Map<string, {
    name: string;
    direction: Direction;
    items: { tx: Transaction; effect: number; category: Category | null }[];
  }>();

  for (const tx of data.transactions) {
    const account = data.accounts.find(a => a.id === tx.accountId);
    const accountType = account?.type;
    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;

    const effect = cashEffect(accountType, tx.amountCents, category);
    if (effect === 0) continue;

    // Skip positive effect on credit account (a refund)
    if (effect > 0 && accountType === "credit") continue;

    const name = nameOf(tx);
    if (!name) continue;

    const direction: Direction = effect > 0 ? "in" : "out";
    const key = direction + "\n" + name;

    if (!map.has(key)) {
      map.set(key, { name, direction, items: [] });
    }
    map.get(key)!.items.push({ tx, effect, category });
  }

  const result: NameGroup[] = [];

  for (const [key, { name, direction, items }] of map.entries()) {
    // ids: all transaction ids
    const ids = items.map(i => i.tx.id);

    // category: newest labeled transaction (by date, then larger id)
    let category: Category | null = null;
    let newestLabeled: { date: string; id: string } | null = null;
    for (const item of items) {
      if (item.category !== null) {
        if (newestLabeled === null ||
            item.tx.date > newestLabeled.date ||
            (item.tx.date === newestLabeled.date && item.tx.id > newestLabeled.id)) {
          newestLabeled = { date: item.tx.date, id: item.tx.id };
          category = item.category;
        }
      }
    }

    // occurrences: transactions on one date merged, amountCents = Math.abs(summed effects)
    const dateMap = new Map<string, number>();
    for (const item of items) {
      const existing = dateMap.get(item.tx.date) || 0;
      dateMap.set(item.tx.date, existing + item.effect);
    }

    const occurrences: Occurrence[] = [];
    for (const [date, sum] of dateMap.entries()) {
      occurrences.push({ date, amountCents: Math.abs(sum) });
    }

    // Sort by date ascending
    occurrences.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));

    // Only newest MAX_OCCURRENCES
    const trimmed = occurrences.slice(-MAX_OCCURRENCES);

    result.push({ name, direction, category, ids, occurrences: trimmed });
  }

  return result;
}
```

Wait, I need to check the type error for `data.labels[tx.id]`. The issue is that `data.labels` is a `Record<string, Label>`, and with `noUncheckedIndexedAccess`, `data.labels[tx.id]` is `Label | undefined`. But we check `Object.hasOwn(data.labels, tx.id)` first, so we know it exists. We need to use `!` to assert it's not undefined.

Actually, looking at the code again:
```ts
const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;
```

The issue is that `data.labels[tx.id]` is `Label | undefined`, and then we access `.category` on it. With `noUncheckedIndexedAccess`, this would be a type error because `data.labels[tx.id]` might be undefined.

We need to use `!` to assert it's not undefined:
```ts
const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;
```

Now let me check the other functions for type errors:

**day-number**:
```ts
const [year, month, day] = date.split('-').map(Number);
```
With `noUncheckedIndexedAccess`, `date.split('-')` returns `string[]`, and the elements are `string | undefined`. But we're using destructuring, which TypeScript should handle correctly... Actually, no. With `noUncheckedIndexedAccess`, the type of `date.split('-')` is `string[]`, but the type of each element is `string | undefined`. When we destructure, TypeScript might complain that the elements might be undefined.

Let me think about this more carefully. The `split` method returns `string[]`, which means an array of strings. But with `noUncheckedIndexedAccess`, when you access an element of an array, TypeScript adds `| undefined` to the type. So `arr[0]` is `string | undefined`. But when you destructure, like `[a, b, c] = arr`, TypeScript knows that if the array has at least 3 elements, then a, b, c are all `string`. But the problem is that TypeScript doesn't know that `date.split('-')` has exactly 3 elements.

Actually, looking at the error message again: "tsc: day-number, median-cents, group-by-name (data.labels[tx.id] possibly undefined), match-cadence, days-of-month: "possibly undefined" errors".

So the error is specifically about "possibly undefined" in these functions. Let me think about what could be undefined:

**day-number**: The issue is likely with `date.split('-')`. With `noUncheckedIndexedAccess`, `date.split('-')` returns `string[]`, but the elements might be undefined. Actually, no, `split` always returns an array of strings, not strings that might be undefined. But the issue might be that TypeScript doesn't know the array has at least 3 elements.

Wait, I think the issue is different. Let me re-read the error message: "possibly undefined" errors. This suggests that TypeScript is complaining about accessing an element that might be undefined.

In `day-number`, the issue is:
```ts
const [year, month, day] = date.split('-').map(Number);
```

With `noUncheckedIndexedAccess`, `date.split('-')` returns `string[]`, but the type is actually `string[]` (not `Array<string | undefined>`). However, when you access an element like `arr[0]`, TypeScript adds `| undefined`. But when you destructure, TypeScript should handle this correctly...

Actually, I think the issue is that `date.split('-')` returns `string[]`, but with `noUncheckedIndexedAccess`, the type of `date.split('-')[0]` is `string | undefined`. But when you destructure, TypeScript knows that if you're destructuring 3 elements, the array must have at least 3 elements. But TypeScript might still complain because it doesn't know that

### Tool read_file

```
{"path":"packages/shared/src/forecast.test.ts"}
```

→

```
    1  // AC2 to AC4 and AC6.
    2  import { describe, expect, it } from "vitest";
    3  import { cashEffect, cashForecast, dayDate, dayNumber, detectRecurring, recurringDates } from "./forecast.ts";
    4  import { account, dataSet, series, type Spec } from "./forecast-fixtures.ts";
    5  
    6  describe("dayNumber and dayDate", () => {
    7    it("counts days from 1970-01-01", () => {
    8      expect([dayNumber("1970-01-01"), dayNumber("1970-01-02"), dayNumber("1969-12-31")]).toEqual([0, 1, -1]);
    9      expect([dayDate(0), dayDate(1), dayDate(-1)]).toEqual(["1970-01-01", "1970-01-02", "1969-12-31"]);
   10    });
   11  
   12    it("round-trips across a leap day", () => {
   13      const start = dayNumber("2028-02-28");
   14      expect([1, 2].map((n) => dayDate(start + n))).toEqual(["2028-02-29", "2028-03-01"]);
   15      expect(dayNumber("2028-03-01") - start).toBe(2);
   16      for (let day = start - 400; day < start + 400; day++) expect(dayNumber(dayDate(day))).toBe(day);
   17    });
   18  });
   19  
   20  describe("cashEffect", () => {
   21    const types = ["checking", "savings", "credit", "loan", undefined] as const;
   22  
   23    it("ignores a loan account", () => {
   24      for (const category of [null, "interest", "loan_payment", "income"] as const) {
   25        expect(cashEffect("loan", -500, category)).toBe(0);
   26        expect(cashEffect("loan", 500, category)).toBe(0);
   27      }
   28    });
   29  
   30    it("ignores transfers and card payments", () => {
   31      for (const type of types) {
   32        for (const category of ["transfer", "card_payment"] as const) {
   33          expect(cashEffect(type, -500, category)).toBe(0);
   34          expect(cashEffect(type, 500, category)).toBe(0);
   35        }
   36      }
   37    });
   38  
   39    it("counts a loan payment once, on the account paying it", () => {
   40      for (const type of ["checking", "savings", undefined] as const) {
   41        expect(cashEffect(type, -500, "loan_payment")).toBe(-500);
   42        expect(cashEffect(type, 500, "loan_payment")).toBe(0);
   43      }
   44      expect(cashEffect("credit", -500, "loan_payment")).toBe(0);
   45      expect(cashEffect("credit", 500, "loan_payment")).toBe(0);
   46    });
   47  
   48    it("counts everything else as it is", () => {
   49      for (const type of ["checking", "savings", "credit", undefined] as const) {
   50        for (const category of [null, "dining", "income", "Kids"]) {
   51          expect(cashEffect(type, -500, category)).toBe(-500);
   52          expect(cashEffect(type, 500, category)).toBe(500);
   53        }
   54      }
   55    });
   56  
   57    it("never returns -0", () => {
   58      for (const type of types) {
   59        expect(Object.is(cashEffect(type, -0, null), 0)).toBe(true);
   60        expect(Object.is(cashEffect(type, 0, "loan_payment"), 0)).toBe(true);
   61      }
   62    });
   63  });
   64  
   65  describe("recurringDates", () => {
   66    const month = (days: number[], lastDate: string) => ({ every: "month" as const, days, lastDate });
   67  
   68    it("gives the first of the next month, with until included", () => {
   69      const item = month([1], "2026-11-30");
   70      expect(recurringDates(item, "2026-11-30", "2027-01-01")).toEqual(["2027-01-01"]);
   71      expect(recurringDates(item, "2026-11-30", "2026-12-31")).toEqual([]);
   72    });
   73  
   74    it("uses the last day of a month that lacks the day", () => {
   75      expect(recurringDates(month([31], "2026-12-31"), "2026-12-31", "2027-04-01"))
   76        .toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
   77    });
   78  
   79    it("handles a leap February", () => {
   80      expect(recurringDates(month([31], "2028-01-31"), "2028-01-31", "2028-03-31")).toEqual(["2028-02-29", "2028-03-31"]);
   81      expect(recurringDates(month([30], "2028-01-30"), "2028-01-30", "2028-03-30")).toEqual(["2028-02-29", "2028-03-3
```

## ERROR

llama server HTTP 400: {"error":{"code":400,"message":"request (33055 tokens) exceeds the available context size (32768 tokens), try increasing it","type":"exceed_context_size_error","n_prompt_tokens":33055,"n_ctx":32768}}
