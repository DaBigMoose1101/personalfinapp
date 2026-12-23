// The spending categories. Kept free of zod so the dashboard can list them.
export const CATEGORIES = [
  "income",
  "housing",
  "utilities",
  "insurance",
  "subscriptions",
  "groceries",
  "dining",
  "transport",
  "shopping",
  "health",
  "entertainment",
  "travel",
  "fees",
  "interest",
  "transfer",
  "card_payment",
  "loan_payment",
  "other",
] as const;

/** The most categories the user can create. */
export const MAX_CUSTOM_CATEGORIES = 50;
/** The longest name of a category the user creates, in code points. */
export const MAX_CATEGORY_NAME = 40;

// FACTORY:BEGIN normalize-category-name
/**
 * The stored form of a name for a category of the user's own, or null if it can't be one.
 * `raw` is put in NFC form, every run of whitespace becomes one space, and it is trimmed. The
 * result is refused (null) if it: has a control, format, surrogate or line/paragraph separator
 * character (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u); is longer than MAX_CATEGORY_NAME code
 * points; has no letter or digit (/[\p{L}\p{N}]/u); or, ignoring case (toLowerCase), equals
 * "unlabeled", "__proto__", a CATEGORIES entry, or a CATEGORIES entry with "_" replaced by a
 * space ("card payment").
 */
export function normalizeCategoryName(raw: string): string | null {
  throw new Error("not implemented");
}
// FACTORY:END normalize-category-name
