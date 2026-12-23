# implement format

target: packages/web/src/format.ts
markers: format-day, format-month, category-label, format-balance

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to do:

1. I need to implement 4 functions in `packages/web/src/format.ts`:
   - `formatDay(date: string): string` - formats a date string "YYYY-MM-DD" to "Dec 22, 2026"
   - `formatMonth(month: string): string` - formats a month string "YYYY-MM" to "December 2026"
   - `categoryLabel(category: Category | null): string` - formats category names
   - `formatBalance(account: Account): string` - formats account balance

2. I need to read the test file to understand what's expected
3. I need to check the types in the shared schemas
4. I need to check how formatCents works

Let me start by reading the relevant files.

### Tool read_file

```
{"path":"packages/web/src/format.ts"}
```

→

```
    1  // How values are shown on the dashboard.
    2  import { formatCents } from "@finapp/shared/money";
    3  import type { Account, Category } from "@finapp/shared/schemas";
    4  
    5  // FACTORY:BEGIN format-day
    6  /**
    7   * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
    8   * time zone never changes the day. `date` is a real YYYY-MM-DD date.
    9   */
   10  export function formatDay(date: string): string {
   11    throw new Error("not implemented");
   12  }
   13  // FACTORY:END format-day
   14  
   15  // FACTORY:BEGIN format-month
   16  /**
   17   * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
   18   */
   19  export function formatMonth(month: string): string {
   20    throw new Error("not implemented");
   21  }
   22  // FACTORY:END format-month
   23  
   24  // FACTORY:BEGIN category-label
   25  /**
   26   * A category as words: the first letter capitalized and every "_" replaced by a space, so
   27   * "card_payment" gives "Card payment" and "dining" gives "Dining". null gives "Unlabeled".
   28   */
   29  export function categoryLabel(category: Category | null): string {
   30    throw new Error("not implemented");
   31  }
   32  // FACTORY:END category-label
   33  
   34  // FACTORY:BEGIN format-balance
   35  /**
   36   * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
   37   * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
   38   * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
   39   */
   40  export function formatBalance(account: Account): string {
   41    throw new Error("not implemented");
   42  }
   43  // FACTORY:END format-balance
```

### Tool read_file

```
{"path":"packages/web/src/format.test.ts"}
```

→

```
    1  import type { Account } from "@finapp/shared/schemas";
    2  import { afterEach, describe, expect, it } from "vitest";
    3  import { categoryLabel, formatBalance, formatDay, formatMonth } from "./format.ts";
    4  
    5  const zone = process.env.TZ;
    6  afterEach(() => {
    7    if (zone === undefined) delete process.env.TZ;
    8    else process.env.TZ = zone;
    9  });
   10  
   11  describe("formatDay and formatMonth", () => {
   12    it.each(["UTC", "Pacific/Kiritimati", "Pacific/Pago_Pago"])("give the same day and month in %s", (tz) => {
   13      process.env.TZ = tz;
   14      expect(formatDay("2026-12-22")).toBe("Dec 22, 2026");
   15      expect(formatDay("2026-01-01")).toBe("Jan 1, 2026");
   16      expect(formatMonth("2026-12")).toBe("December 2026");
   17      expect(formatMonth("2026-01")).toBe("January 2026");
   18    });
   19  });
   20  
   21  describe("categoryLabel", () => {
   22    it.each([
   23      ["card_payment", "Card payment"],
   24      ["loan_payment", "Loan payment"],
   25      ["dining", "Dining"],
   26      ["other", "Other"],
   27      [null, "Unlabeled"],
   28    ] as const)("names %s %s", (category, text) => {
   29      expect(categoryLabel(category)).toBe(text);
   30    });
   31  });
   32  
   33  describe("formatBalance", () => {
   34    const account = (type: Account["type"], balanceCents: number): Account => ({
   35      id: "a", name: "A", institution: "B", type, balanceCents, creditLimitCents: null,
   36    });
   37  
   38    it.each([
   39      ["credit", -300000, "$3,000.00 owed"],
   40      ["loan", -5, "$0.05 owed"],
   41      ["credit", 1000, "$10.00"],
   42      ["credit", 0, "$0.00"],
   43      ["loan", -0, "$0.00"],
   44      ["checking", -2500, "-$25.00"],
   45      ["savings", 600000, "$6,000.00"],
   46    ] as const)("shows a %s balance of %d as %s", (type, cents, text) => {
   47      expect(formatBalance(account(type, cents))).toBe(text);
   48    });
   49  });
```

### Tool read_file

```
{"path":"packages/shared/src/schemas.ts"}
```

→

```
    1  // The shapes of the data files. Kept out of index.ts so the web bundle doesn't need zod.
    2  //
    3  // Signs: an outflow is negative and an inflow positive, on every account. A card purchase is
    4  // negative on the card; a card payment is negative on checking and positive on the card.
    5  // balanceCents follows the same rule, so money owed is negative, and posted transactions add
    6  // up to the change in balance.
    7  import { z } from "zod";
    8  
    9  export const CATEGORIES = [
   10    "income",
   11    "housing",
   12    "utilities",
   13    "insurance",
   14    "subscriptions",
   15    "groceries",
   16    "dining",
   17    "transport",
   18    "shopping",
   19    "health",
   20    "entertainment",
   21    "travel",
   22    "fees",
   23    "interest",
   24    "transfer",
   25    "card_payment",
   26    "loan_payment",
   27    "other",
   28  ] as const;
   29  
   30  export const categorySchema = z.enum(CATEGORIES);
   31  export type Category = z.infer<typeof categorySchema>;
   32  
   33  const id = z.string().min(1);
   34  /** A safe integer number of cents. */
   35  const cents = z.int();
   36  /** A real calendar date, YYYY-MM-DD. */
   37  const date = z.iso.date();
   38  
   39  export const accountSchema = z.strictObject({
   40    id,
   41    name: z.string().min(1),
   42    institution: z.string().min(1),
   43    type: z.enum(["checking", "savings", "credit", "loan"]),
   44    balanceCents: cents,
   45    creditLimitCents: cents.min(0).nullable(),
   46  });
   47  export type Account = z.infer<typeof accountSchema>;
   48  
   49  export const liabilitySchema = z.strictObject({
   50    accountId: id,
   51    /** 22.99 means 22.99%. */
   52    aprPercent: z.number().min(0).nullable(),
   53    minimumPaymentCents: cents.min(0).nullable(),
   54    nextPaymentDueDate: date.nullable(),
   55  });
   56  export type Liability = z.infer<typeof liabilitySchema>;
   57  
   58  export const transactionSchema = z.strictObject({
   59    id,
   60    accountId: id,
   61    date,
   62    amountCents: cents,
   63    /** Raw bank text. */
   64    description: z.string(),
   65    merchant: z.string().min(1).nullable(),
   66    pending: z.boolean(),
   67    /** The pending record this one replaced. */
   68    pendingTransactionId: id.nullable(),
   69  });
   70  export type Transaction = z.infer<typeof transactionSchema>;
   71  
   72  export const labelSchema = z.strictObject({
   73    category: categorySchema,
   74    setBy: z.enum(["user", "agent"]),
   75  });
   76  export type Label = z.infer<typeof labelSchema>;
   77  
   78  export const accountsSchema = z
   79    .array(accountSchema)
   80    .refine((items) => new Set(items.map((item) => item.id)).size === items.length);
   81  
   82  export const liabilitiesSchema = z
   83    .array(liabilitySchema)
   84    .refine((items) => new Set(items.map((item) => item.accountId)).size === items.length);
   85  
   86  /** Transaction id to label. */
   87  export const labelsSchema = z.record(id, labelSchema);
   88  
   89  /** Merchant to category. */
   90  export const rulesSchema = z.record(z.string().min(1), categorySchema);
```

## Turn 2 (tool_calls)

### Thinking

Now I have all the information I need. Let me implement each function:

1. **formatDay**: Takes "YYYY-MM-DD", creates a UTC Date, formats as "Dec 22, 2026" using en-US locale with short month.

2. **formatMonth**: Takes "YYYY-MM", creates a UTC Date (need to append "-01" for the day), formats as "December 2026" using en-US locale with long month.

3. **categoryLabel**: Takes Category | null. If null, return "Unlabeled". Otherwise, replace "_" with space, capitalize first letter.

4. **formatBalance**: Takes Account. If type is "credit" or "loan" and balanceCents is negative, formatCents of the absolute value + " owed". Otherwise, just formatCents(balanceCents).

Let me write these functions:

### Tool write_function

```
{"marker":"format-day","code":"// FACTORY:BEGIN format-day\n/**\n * \"2026-12-22\" gives \"Dec 22, 2026\" (en-US, short month), computed in UTC so the computer's\n * time zone never changes the day. `date` is a real YYYY-MM-DD date.\n */\nexport function formatDay(date: string): string {\n  const [year, month, day] = date.split(\"-\");\n  const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));\n  return d.toLocaleDateString(\"en-US\", {\n    timeZone: \"UTC\",\n    month: \"short\",\n    day: \"numeric\",\n    year: \"numeric\",\n  });\n}\n// FACTORY:END format-day"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"format-month","code":"// FACTORY:BEGIN format-month\n/**\n * \"2026-12\" gives \"December 2026\" (en-US, long month), computed in UTC. `month` is YYYY-MM.\n */\nexport function formatMonth(month: string): string {\n  const [year, mo] = month.split(\"-\");\n  const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));\n  return d.toLocaleDateString(\"en-US\", {\n    timeZone: \"UTC\",\n    month: \"long\",\n    year: \"numeric\",\n  });\n}\n// FACTORY:END format-month"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"category-label","code":"// FACTORY:BEGIN category-label\n/**\n * A category as words: the first letter capitalized and every \"_\" replaced by a space, so\n * \"card_payment\" gives \"Card payment\" and \"dining\" gives \"Dining\". null gives \"Unlabeled\".\n */\nexport function categoryLabel(category: Category | null): string {\n  if (category === null) return \"Unlabeled\";\n  return category.replace(/_/g, \" \").replace(/\\b\\w/, (c) => c.toUpperCase());\n}\n// FACTORY:END category-label"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"format-balance","code":"// FACTORY:BEGIN format-balance\n/**\n * An account's balance. A negative balance on a \"credit\" or \"loan\" account is money owed:\n * formatCents of the positive amount followed by \" owed\" (\"$3,000.00 owed\"). Otherwise\n * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.\n */\nexport function formatBalance(account: Account): string {\n  if ((account.type === \"credit\" || account.type === \"loan\") && account.balanceCents < 0) {\n    return formatCents(-account.balanceCents) + \" owed\";\n  }\n  return formatCents(account.balanceCents);\n}\n// FACTORY:END format-balance"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite without them.

### Tool write_function

```
{"marker":"format-day","code":"/**\n * \"2026-12-22\" gives \"Dec 22, 2026\" (en-US, short month), computed in UTC so the computer's\n * time zone never changes the day. `date` is a real YYYY-MM-DD date.\n */\nexport function formatDay(date: string): string {\n  const [year, month, day] = date.split(\"-\");\n  const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));\n  return d.toLocaleDateString(\"en-US\", {\n    timeZone: \"UTC\",\n    month: \"short\",\n    day: \"numeric\",\n    year: \"numeric\",\n  });\n}"}
```

→

```
OK: wrote 14 lines between the format-day markers; still to write: format-month, category-label, format-balance
```

### Tool write_function

```
{"marker":"format-month","code":"/**\n * \"2026-12\" gives \"December 2026\" (en-US, long month), computed in UTC. `month` is YYYY-MM.\n */\nexport function formatMonth(month: string): string {\n  const [year, mo] = month.split(\"-\");\n  const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));\n  return d.toLocaleDateString(\"en-US\", {\n    timeZone: \"UTC\",\n    month: \"long\",\n    year: \"numeric\",\n  });\n}"}
```

→

```
OK: wrote 12 lines between the format-month markers; still to write: category-label, format-balance
```

### Tool write_function

```
{"marker":"category-label","code":"/**\n * A category as words: the first letter capitalized and every \"_\" replaced by a space, so\n * \"card_payment\" gives \"Card payment\" and \"dining\" gives \"Dining\". null gives \"Unlabeled\".\n */\nexport function categoryLabel(category: Category | null): string {\n  if (category === null) return \"Unlabeled\";\n  return category.replace(/_/g, \" \").replace(/\\b\\w/, (c) => c.toUpperCase());\n}"}
```

→

```
OK: wrote 8 lines between the category-label markers; still to write: format-balance
```

### Tool write_function

```
{"marker":"format-balance","code":"/**\n * An account's balance. A negative balance on a \"credit\" or \"loan\" account is money owed:\n * formatCents of the positive amount followed by \" owed\" (\"$3,000.00 owed\"). Otherwise\n * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.\n */\nexport function formatBalance(account: Account): string {\n  if ((account.type === \"credit\" || account.type === \"loan\") && account.balanceCents < 0) {\n    return formatCents(-account.balanceCents) + \" owed\";\n  }\n  return formatCents(account.balanceCents);\n}"}
```

→

```
OK: wrote 11 lines between the format-balance markers; all functions written
```

## Stopped: every marker written
