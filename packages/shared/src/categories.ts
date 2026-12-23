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
  // NFC form, collapse whitespace runs to single space, trim
  let name = raw.normalize("NFC").replace(/\s+/g, " ").trim();

  // Check for control, format, surrogate, line/paragraph separator characters
  if (/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(name)) {
    return null;
  }

  // Check length in code points
  if (Array.from(name).length > MAX_CATEGORY_NAME) {
    return null;
  }

  // Must contain at least one letter or digit
  if (!/[\p{L}\p{N}]/u.test(name)) {
    return null;
  }

  // Refuse reserved names (case-insensitive)
  const lower = name.toLowerCase();
  if (lower === "unlabeled" || lower === "__proto__") {
    return null;
  }

  // Refuse any CATEGORIES entry or entry with "_" replaced by a space
  for (const cat of CATEGORIES) {
    if (lower === cat.toLowerCase() || lower === cat.replace(/_/g, " ").toLowerCase()) {
      return null;
    }
  }

  return name;
}
// FACTORY:END normalize-category-name
