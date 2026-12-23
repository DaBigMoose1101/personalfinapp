target: packages/shared/src/labels.ts
markers: clean-merchant, effective-labels, rule-effect

## Functions
```ts
/** null if `merchant` is null or is empty after cleanBankText; else the cleaned text. */
export function cleanMerchant(merchant: string | null): string | null {
  throw new Error("not implemented");
}
// 
/**
 * The winning label of each transaction, keyed by transaction id. For each transaction of
 * sources.transactions, the first that exists:
 * 1. its own stored label with setBy "user" (that label);
 * 2. a rule for its merchant: key = cleanMerchant(merchant); if key is not null and
 *    Object.hasOwn(sources.rules, key), the label is { category: sources.rules[key], setBy: "user" };
 * 3. its own stored label with setBy "agent";
 * 4. nothing: the transaction is left out.
 * The rule key matches the whole cleaned text exactly, including letter case. Stored labels whose
 * transaction doesn't exist are left out. Both records are looked up only with Object.hasOwn (so
 * ids and merchants like "constructor" are safe) and the result is built with Object.fromEntries.
 * Changes none of its inputs.
 */
export function effectiveLabels(sources: LabelSources): Record<string, Label> {
  throw new Error("not implemented");
}
// 
/**
 * What a rule `merchant` -> `category` would do. `matching`: how many transactions have
 * cleanMerchant(merchant of the transaction) === `merchant` (exact, never for a null one).
 * `changing`: how many transactions would have a different effective category (effectiveLabels,
 * unlabeled counting as its own value) if rules[merchant] were `category`, compared with the
 * rules as they are now. So it is 0 if that rule already exists. To add the rule to a copy, use
 * Object.fromEntries([...Object.entries(sources.rules), [merchant, category]]). Changes none of
 * its inputs.
 */
export function ruleEffect(
  sources: LabelSources,
  merchant: string,
  category: Category,
): { matching: number; changing: number } {
  throw new Error("not implemented");
}
// ```

## Context
cleanBankText(text: string): string is in packages/shared/src/bank-text.ts. Label and Transaction are in packages/shared/src/schemas.ts. Label is { category: Category; setBy: "user" | "agent" }.

## Tests
packages/shared/src/labels.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
ruleEffect should call effectiveLabels twice (current rules, then with the added rule) and compare categories per transaction.
