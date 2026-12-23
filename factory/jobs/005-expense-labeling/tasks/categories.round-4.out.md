# implement categories.round-4

target: packages/shared/src/categories.ts
markers: normalize-category-name

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code, constants, and imports.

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
   39    throw new Error("not implemented");
   40  }
   41  // FACTORY:END normalize-category-name
```

### Tool read_file

```
{"path":"packages/shared/src/categories.test.ts"}
```

→

```
    1  import { describe, expect, it } from "vitest";
    2  import { CATEGORIES, normalizeCategoryName } from "./categories.ts";
    3  import { categoriesSchema } from "./schemas.ts";
    4  
    5  describe("normalizeCategoryName", () => {
    6    it.each([
    7      ["Kids", "Kids"],
    8      ["  Kids   and  pets ", "Kids and pets"],
    9      ["Cafe\u0301", "Caf\u00e9"],
   10      ["<img src=x>", "<img src=x>"],
   11      ["constructor", "constructor"],
   12      ["401k", "401k"],
   13      ["x".repeat(40), "x".repeat(40)],
   14    ])("stores %j as %j", (raw, name) => {
   15      expect(normalizeCategoryName(raw)).toBe(name);
   16      expect(normalizeCategoryName(name)).toBe(name);
   17    });
   18  
   19    it.each([
   20      "", "   ", "---", "x".repeat(41), "a\u0000b", "a\u202eb", "a\u200bb", "Unlabeled", "UNLABELED", "__proto__",
   21      "Dining", "card_payment", "Card Payment", "Loan  payment",
   22    ])("refuses %j", (raw) => {
   23      expect(normalizeCategoryName(raw)).toBeNull();
   24    });
   25  
   26    it("refuses every built-in name", () => {
   27      for (const category of CATEGORIES) expect(normalizeCategoryName(category.toUpperCase())).toBeNull();
   28    });
   29  });
   30  
   31  describe("categoriesSchema", () => {
   32    it("takes up to 50 different names", () => {
   33      const names = Array.from({ length: 50 }, (_, i) => `C${i}`);
   34      expect(categoriesSchema.safeParse(names).success).toBe(true);
   35      expect(categoriesSchema.safeParse([...names, "more"]).success).toBe(false);
   36      expect(categoriesSchema.safeParse(["Kids", "kids"]).success).toBe(false);
   37    });
   38  });
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture of what needs to be done. Let me implement `normalizeCategoryName` based on the requirements:

1. NFC form normalization
2. Collapse whitespace runs to single space
3. Trim
4. Refuse if:
   - Has control, format, surrogate, or line/paragraph separator character (`/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u`)
   - Longer than MAX_CATEGORY_NAME (40) code points
   - Has no letter or digit (`/[\p{L}\p{N}]/u`)
   - Ignoring case, equals "unlabeled", "__proto__", a CATEGORIES entry, or a CATEGORIES entry with "_" replaced by a space

Let me check the test cases:
- "Kids" → "Kids" ✓
- "  Kids   and  pets " → "Kids and pets" ✓
- "Cafe\u0301" → "Caf\u00e9" (NFC normalization) ✓
- "<img src=x>" → "<img src=x>" (no letters/digits? Wait, it has letters... let me check again)
  - Actually "<img src=x>" has letters (i, m, g, s, r, c, x), so it passes the letter/digit check. ✓
- "constructor" → "constructor" (not in CATEGORIES, not "unlabeled", not "__proto__") ✓
- "401k" → "401k" (has letter 'k') ✓
- "x".repeat(40) → "x".repeat(40) (exactly 40 code points) ✓

Refused cases:
- "" → null (no letter or digit)
- "   " → null (after trimming, empty, no letter or digit)
- "---" → null (no letter or digit)
- "x".repeat(41) → null (too long)
- "a\u0000b" → null (control character)
- "a\u202eb" → null (paragraph separator)
- "a\u200bb" → null (format character)
- "Unlabeled" → null (equals "unlabeled" case-insensitive)
- "UNLABELED" → null
- "__proto__" → null
- "Dining" → null (in CATEGORIES)
- "card_payment" → null (in CATEGORIES)
- "Card Payment" → null (equals "card payment" which is "card_payment" with _ replaced by space)
- "Loan  payment" → null (equals "loan payment" which is "loan_payment" with _ replaced by space)

Wait, let me re-check "<img src=x>". It has letters (i, m, g, s, r, c, x) so it should pass. The test expects it to be stored as-is. ✓

Now for the implementation:

```ts
export function normalizeCategoryName(raw: string): string | null {
  // NFC form
  let name = raw.normalize("NFC");
  // Collapse whitespace
  name = name.replace(/\s+/g, " ");
  // Trim
  name = name.trim();
  
  // Check for control, format, surrogate, line/paragraph separator characters
  // Note: the constraint says "Check for control/format characters AFTER collapsing whitespace"
  // So we check after the whitespace collapsing but the regex should still work
  if (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) {
    return null;
  }
  
  // Check length in code points
  if (Array.from(name).length > MAX_CATEGORY_NAME) {
    return null;
  }
  
  // Check for at least one letter or digit
  if (!/[\p{L}\p{N}]/u.test(name)) {
    return null;
  }
  
  // Check against reserved names (case-insensitive)
  const lower = name.toLowerCase();
  if (lower === "unlabeled" || lower === "__proto__") {
    return null;
  }
  
  // Check against CATEGORIES entries and their _-to-space variants
  for (const cat of CATEGORIES) {
    if (lower === cat.toLowerCase() || lower === cat.replace(/_/g, " ").toLowerCase()) {
      return null;
    }
  }
  
  return name;
}
```

Wait, let me reconsider the order. The constraint says "Check for control/format characters AFTER collapsing whitespace." This implies we should do the whitespace collapsing first, then check for those characters. My current order does that.

But wait, I also need to think about whether the surrogate check (`\p{Cs}`) would still apply after NFC normalization. NFC normalization should handle most surrogate issues, but the constraint specifically mentions checking for them. Let me keep it.

Actually, looking more carefully at the constraint: "Check for control/format characters AFTER collapsing whitespace." This is specifically about the order - we should collapse whitespace first, then check. My implementation does this correctly.

Let me verify the test cases once more:

For "Card Payment":
- After NFC, whitespace collapse, trim: "Card Payment"
- No control/format chars
- Length: 12 <= 40 ✓
- Has letters ✓
- lower = "card payment"
- CATEGORIES includes "card_payment", and "card_payment".replace(/_/g, " ") = "card payment"
- lower === "card payment".toLowerCase() → true, so return null ✓

For "Loan  payment":
- After NFC, whitespace collapse: "Loan  payment" → "Loan payment"
- Trim: "Loan payment"
- lower = "loan payment"
- CATEGORIES includes "loan_payment", and "loan_payment".replace(/_/g, " ") = "loan payment"
- lower === "loan payment".toLowerCase() → true, so return null ✓

Looks correct! Let me write the function.

### Tool write_function

```
{"marker":"normalize-category-name","code":"export function normalizeCategoryName(raw: string): string | null {\n  // NFC form, collapse whitespace runs to single space, trim\n  let name = raw.normalize(\"NFC\").replace(/\\s+/g, \" \").trim();\n\n  // Check for control, format, surrogate, line/paragraph separator characters\n  if (/[\\p{Cc}\\p{Cf}\\p{Cs}\\p{Zl}\\p{Zp}]/u.test(name)) {\n    return null;\n  }\n\n  // Check length in code points\n  if (Array.from(name).length > MAX_CATEGORY_NAME) {\n    return null;\n  }\n\n  // Must contain at least one letter or digit\n  if (!/[\\p{L}\\p{N}]/u.test(name)) {\n    return null;\n  }\n\n  // Refuse reserved names (case-insensitive)\n  const lower = name.toLowerCase();\n  if (lower === \"unlabeled\" || lower === \"__proto__\") {\n    return null;\n  }\n\n  // Refuse any CATEGORIES entry or entry with \"_\" replaced by a space\n  for (const cat of CATEGORIES) {\n    if (lower === cat.toLowerCase() || lower === cat.replace(/_/g, \" \").toLowerCase()) {\n      return null;\n    }\n  }\n\n  return name;\n}"}
```

→

```
OK: wrote 43 lines between the normalize-category-name markers; all functions written
```

## Stopped: every marker written
