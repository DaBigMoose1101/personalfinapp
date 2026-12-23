target: packages/web/src/RulesSection.tsx
markers: rules-section

## Functions (current code)
```ts
/**
 * Suggested and approved rules. Returns null when both lists are empty. Otherwise a fragment
 * written as <>{proposals.length > 0 && <section>}{rules.length > 0 && <section>}</> (no array),
 * so each section keeps its position:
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
 *     <span className="merchant">{merchant}</span> <span>{categoryLabel(category)}</span>
 *     <span className="note">{"1 transaction" or "<n> transactions"}</span> (one string, matching)
 *     <button type="button" aria-label={`Remove rule for ${merchant}`}>Remove</button>
 * Buttons call onChange("/api/rules/approve", { id }), onChange("/api/rules/reject", { id }) and
 * onChange("/api/rules/remove", { merchant }). While `saving`, every button has
 * aria-disabled="true" (never the disabled attribute) and clicks do nothing. Merchants are bank
 * text: render them only as React text.
 */
export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
  if (proposals.length === 0 && rules.length === 0) {
    return null;
  }

  const elements: ReactElement[] = [];

  if (proposals.length > 0) {
    elements.push(
      <section aria-labelledby="suggested-rules-heading">
        <h2 id="suggested-rules-heading">Suggested rules</h2>
        <ul className="rules">
          {proposals.map((p) => (
            <li key={p.id}>
              <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>
              <p className="note">Matches {p.matching} {p.matching === 1 ? "transaction" : "transactions"} and changes {p.changing}. Labels you set yourself stay.</p>
              <button
                type="button"
                aria-label={`Approve rule for ${String(p.merchant)}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/rules/approve", { id: p.id })}
              >Approve</button>
              <button
                type="button"
                aria-label={`Reject rule for ${String(p.merchant)}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/rules/reject", { id: p.id })}
              >Reject</button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (rules.length > 0) {
    elements.push(
      <section aria-labelledby="your-rules-heading">
        <h2 id="your-rules-heading">Your rules</h2>
        <ul className="rules">
          {rules.map((r) => (
            <li key={r.merchant}>
              <span>{String(r.merchant)}</span>
              <span>{categoryLabel(r.category)}</span>
              <span className="note">{`${r.matching} ${r.matching === 1 ? "transaction" : "transactions"}`}</span>
              <button
                type="button"
                aria-label={`Remove rule for ${String(r.merchant)}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/rules/remove", { merchant: r.merchant })}
              >Remove</button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return <>{elements}</>;
}
```

## Failure
React warns about missing keys, and "Your rules" is remounted when the last suggestion goes; the merchant span has no class.
## Fixes
1. Remove the array of elements. Return <>{proposals.length > 0 && (<section ...>...</section>)}{rules.length > 0 && (<section ...>...</section>)}</>.
2. In "Your rules" rows use <span className="merchant">{merchant}</span>.
3. Change nothing else (same text, attributes and handlers).

## Context
categoryLabel: packages/web/src/format.ts.

## Tests
describe("review round 1") at the end of packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep the signature exactly.
