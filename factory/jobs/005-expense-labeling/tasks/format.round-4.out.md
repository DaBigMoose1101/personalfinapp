# implement format.round-4

target: packages/web/src/format.ts
markers: category-label

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and understanding the context. I need to:
1. Read the target file `packages/web/src/format.ts` to see the current implementation and imports
2. Read the categories file to understand CATEGORIES
3. Read the test file to understand what tests need to pass
4. Implement the function according to the doc comment and constraints

Let me start by reading the necessary files.

### Tool read_file

```
{"path":"packages/web/src/format.ts"}
```

→

```
    1  // How values are shown on the dashboard.
    2  import { CATEGORIES } from "@finapp/shared/categories";
    3  import { formatCents } from "@finapp/shared/money";
    4  import type { Account, Category } from "@finapp/shared/schemas";
    5  
    6  /**
    7   * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
    8   * time zone never changes the day. `date` is a real YYYY-MM-DD date.
    9   */
   10  export function formatDay(date: string): string {
   11    const [year, month, day] = date.split("-");
   12    const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
   13    return d.toLocaleDateString("en-US", {
   14      timeZone: "UTC",
   15      month: "short",
   16      day: "numeric",
   17      year: "numeric",
   18    });
   19  }
   20  
   21  /**
   22   * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
   23   */
   24  export function formatMonth(month: string): string {
   25    const [year, mo] = month.split("-");
   26    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   27    return d.toLocaleDateString("en-US", {
   28      timeZone: "UTC",
   29      month: "long",
   30      year: "numeric",
   31    });
   32  }
   33  
   34  // FACTORY:BEGIN category-label
   35  /**
   36   * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every
   37   * "_" replaced by a space, so "card_payment" gives "Card payment" and "dining" gives "Dining".
   38   * Any other name is the user's own and is returned unchanged. null gives "Unlabeled".
   39   */
   40  export function categoryLabel(category: Category | null): string {
   41    throw new Error("not implemented");
   42  }
   43  // FACTORY:END category-label
   44  
   45  /**
   46   * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
   47   * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
   48   * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
   49   */
   50  export function formatBalance(account: Account): string {
   51    if ((account.type === "credit" || account.type === "loan") && account.balanceCents < 0) {
   52      return formatCents(-account.balanceCents) + " owed";
   53    }
   54    return formatCents(account.balanceCents);
   55  }
```

### Tool read_file

```
{"path":"packages/shared/src/categories.ts"}
```

→

```
    1  // The spending categories. Kept free of zod so the dashboard can list them.
    2  export const CATEGORIES = [
    3    "income",
    4    "housing",
    5    "utilities",
    6    "insurance",
    7    "subscriptions",
    8    "groceries",
    9    "dining",
   10    "transport",
   11    "shopping",
   12    "health",
   13    "entertainment",
   14    "travel",
   15    "fees",
   16    "interest",
   17    "transfer",
   18    "card_payment",
   19    "loan_payment",
   20    "other",
   21  ] as const;
   22  
   23  /** The most categories the user can create. */
   24  export const MAX_CUSTOM_CATEGORIES = 50;
   25  /** The longest name of a category the user creates, in code points. */
   26  export const MAX_CATEGORY_NAME = 40;
   27  
   28  // FACTORY:BEGIN normalize-category-name
   29  /**
   30   * The stored form of a name for a category of the user's own, or null if it can't be one.
   31   * `raw` is put in NFC form, every run of whitespace becomes one space, and it is trimmed. The
   32   * result is refused (null) if it: has a control, format, surrogate or line/paragraph separator
   33   * character (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u); is longer than MAX_CATEGORY_NAME code
   34   * points; has no letter or digit (/[\p{L}\p{N}]/u); or, ignoring case (toLowerCase), equals
   35   * "unlabeled", "__proto__", a CATEGORIES entry, or a CATEGORIES entry with "_" replaced by a
   36   * space ("card payment").
   37   */
   38  export function normalizeCategoryName(raw: string): string | null {
   39    // NFC form, collapse whitespace runs to single space, trim
   40    let name = raw.normalize("NFC").replace(/\s+/g, " ").trim();
   41  
   42    // Check for control, format, surrogate, line/paragraph separator characters
   43    if (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) {
   44      return null;
   45    }
   46  
   47    // Check length in code points
   48    if (Array.from(name).length > MAX_CATEGORY_NAME) {
   49      return null;
   50    }
   51  
   52    // Must contain at least one letter or digit
   53    if (!/[\p{L}\p{N}]/u.test(name)) {
   54      return null;
   55    }
   56  
   57    // Refuse reserved names (case-insensitive)
   58    const lower = name.toLowerCase();
   59    if (lower === "unlabeled" || lower === "__proto__") {
   60      return null;
   61    }
   62  
   63    // Refuse any CATEGORIES entry or entry with "_" replaced by a space
   64    for (const cat of CATEGORIES) {
   65      if (lower === cat.toLowerCase() || lower === cat.replace(/_/g, " ").toLowerCase()) {
   66        return null;
   67      }
   68    }
   69  
   70    return name;
   71  }
   72  // FACTORY:END normalize-category-name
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
   50  
   51  describe("categoryLabel with the user's own categories", () => {
   52    it("shows their names unchanged", () => {
   53      for (const name of ["kids", "my_stuff", "constructor"]) expect(categoryLabel(name)).toBe(name);
   54    });
   55  });
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements:

1. The function `categoryLabel` takes a `Category | null` and returns a string.
2. If `null`, return "Unlabeled".
3. If the category is in `CATEGORIES`, capitalize the first letter and replace "_" with spaces.
4. Any other name (user's own category) is returned unchanged.

Looking at the tests:
- `categoryLabel("card_payment")` → "Card payment"
- `categoryLabel("loan_payment")` → "Loan payment"
- `categoryLabel("dining")` → "Dining"
- `categoryLabel("other")` → "Other"
- `categoryLabel(null)` → "Unlabeled"
- `categoryLabel("kids")` → "kids" (unchanged)
- `categoryLabel("my_stuff")` → "my_stuff" (unchanged)
- `categoryLabel("constructor")` → "constructor" (unchanged)

The key change from the previous body is: the previous implementation always transformed the category (replacing underscores and capitalizing the first letter). The new requirement is to only do this for built-in categories (those in CATEGORIES). User-defined categories should be returned unchanged.

So the implementation should be:
1. If `category === null`, return "Unlabeled"
2. If `category` is in `CATEGORIES`, transform it (replace "_" with " " and capitalize first letter)
3. Otherwise, return `category` unchanged

I need to use `CATEGORIES as readonly string[]` to check if a category is in the list.

Let me write the function:

```ts
export function categoryLabel(category: Category | null): string {
  if (category === null) return "Unlabeled";
  if ((CATEGORIES as readonly string[]).includes(category)) {
    return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
  }
  return category;
}
```

Wait, I need to check the type. `Category` is imported from `@finapp/shared/schemas`. Let me see what that is.

Actually, looking at the constraints: "Use only the imports already in the file; add none and add no new top-level functions". The file already imports `CATEGORIES` from `@finapp/shared/categories`, so I can use it directly.

The constraint says: "CATEGORIES: packages/shared/src/categories.ts (use (CATEGORIES as readonly string[]).includes(category))."

So I should use `(CATEGORIES as readonly string[]).includes(category)`.

Let me verify the logic once more:
- For built-in categories in CATEGORIES: transform (replace "_" with " ", capitalize first letter)
- For user categories not in CATEGORIES: return unchanged
- For null: return "Unlabeled"

This looks correct.

### Tool write_function

```
{"marker":"category-label","code":"// FACTORY:BEGIN category-label\n/**\n * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every\n * \"_\" replaced by a space, so \"card_payment\" gives \"Card payment\" and \"dining\" gives \"Dining\".\n * Any other name is the user's own and is returned unchanged. null gives \"Unlabeled\".\n */\nexport function categoryLabel(category: Category | null): string {\n  if (category === null) return \"Unlabeled\";\n  if ((CATEGORIES as readonly string[]).includes(category)) {\n    return category.replace(/_/g, \" \").replace(/\\b\\w/, (c) => c.toUpperCase());\n  }\n  return category;\n}\n// FACTORY:END category-label"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write the function without them.

### Tool write_function

```
{"marker":"category-label","code":"/**\n * A category as words. A built-in one (in CATEGORIES) has its first letter capitalized and every\n * \"_\" replaced by a space, so \"card_payment\" gives \"Card payment\" and \"dining\" gives \"Dining\".\n * Any other name is the user's own and is returned unchanged. null gives \"Unlabeled\".\n */\nexport function categoryLabel(category: Category | null): string {\n  if (category === null) return \"Unlabeled\";\n  if ((CATEGORIES as readonly string[]).includes(category)) {\n    return category.replace(/_/g, \" \").replace(/\\b\\w/, (c) => c.toUpperCase());\n  }\n  return category;\n}"}
```

→

```
OK: wrote 12 lines between the category-label markers; all functions written
```

## Stopped: every marker written
