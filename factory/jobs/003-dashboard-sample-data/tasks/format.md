target: packages/web/src/format.ts
markers: format-day, format-month, category-label, format-balance

## Functions
```ts
/**
 * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
 * time zone never changes the day. `date` is a real YYYY-MM-DD date.
 */
export function formatDay(date: string): string {
  throw new Error("not implemented");
}

/**
 * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
 */
export function formatMonth(month: string): string {
  throw new Error("not implemented");
}

/**
 * A category as words: the first letter capitalized and every "_" replaced by a space, so
 * "card_payment" gives "Card payment" and "dining" gives "Dining". null gives "Unlabeled".
 */
export function categoryLabel(category: Category | null): string {
  throw new Error("not implemented");
}

/**
 * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
 * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
 * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
 */
export function formatBalance(account: Account): string {
  throw new Error("not implemented");
}
```

## Context
formatCents(cents) is imported from @finapp/shared/money and gives "$1,234.56" / "-$0.05". Account is in packages/shared/src/schemas.ts (type: checking|savings|credit|loan; balanceCents negative = owed).

## Tests
packages/web/src/format.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. Use toLocaleDateString("en-US", { timeZone: "UTC", ... }) on a UTC date.
