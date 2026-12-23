target: packages/web/src/RulesSection.tsx
markers: rules-section

## Functions
```ts
/**
 * Suggested and approved rules. Returns null when both lists are empty. Otherwise a fragment of:
 * when `proposals` is not empty:
 * <section aria-labelledby="suggested-rules-heading">
 *   <h2 id="suggested-rules-heading">Suggested rules</h2>
 *   <ul className="rules"> one <li key={id}> per proposal, in order:
 *     <p>Always label {merchant} as {categoryLabel(category)}</p>
 *     <p className="note">Matches {matching} transactions and changes {changing}. Labels you set yourself stay.</p>
 *     (each <p> holds one string; "transaction" instead of "transactions" when matching is 1)
 *     <button type="button" aria-label={`Approve rule for ${merchant}`}>Approve</button>
 *     <button type="button" aria-label={`Reject rule for ${merchant}`}>Reject</button>
 * when `rules` is not empty:
 * <section aria-labelledby="your-rules-heading">
 *   <h2 id="your-rules-heading">Your rules</h2>
 *   <ul className="rules"> one <li key={merchant}> per rule, in order:
 *     <span>{merchant}</span> <span>{categoryLabel(category)}</span>
 *     <span className="note">{"1 transaction" or "<n> transactions"}</span> (one string, matching)
 *     <button type="button" aria-label={`Remove rule for ${merchant}`}>Remove</button>
 * Buttons call onChange("/api/rules/approve", { id }), onChange("/api/rules/reject", { id }) and
 * onChange("/api/rules/remove", { merchant }). While `saving`, every button has
 * aria-disabled="true" (never the disabled attribute) and clicks do nothing. Merchants are bank
 * text: render them only as React text.
 */
export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
  throw new Error("not implemented");
}
// ```

## Context
Types: packages/shared/src/overview.ts. categoryLabel: packages/web/src/format.ts.

## Tests
describe("rules") in packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
Each sentence in a <p> or <span> must be a single template string.
