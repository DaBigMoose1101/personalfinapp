target: packages/shared/src/labels.ts
markers: effective-labels

## Functions (current code)
```ts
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
  const entries: [string, Label][] = [];

  for (const tx of sources.transactions) {
    let label: Label | undefined;

    // 1. User label
    if (Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id].setBy === "user") {
      label = sources.labels[tx.id];
    }
    // 2. Rule label
    else {
      const ruleKey = cleanMerchant(tx.merchant);
      if (ruleKey !== null && Object.hasOwn(sources.rules, ruleKey)) {
        label = { category: sources.rules[ruleKey], setBy: "user" };
      }
    }
    // 3. Agent label
    if (label === undefined && Object.hasOwn(sources.labels, tx.id) && sources.labels[tx.id].setBy === "agent") {
      label = sources.labels[tx.id];
    }

    if (label !== undefined) {
      entries.push([tx.id, label]);
    }
  }

  return Object.fromEntries(entries);
}
```

## Failure
tsc (noUncheckedIndexedAccess): "Object is possibly 'undefined'" for sources.labels[tx.id].setBy, and sources.rules[ruleKey] has type Category | undefined.
## Fixes
1. After each Object.hasOwn check, add a non-null assertion: sources.labels[tx.id]! and sources.rules[ruleKey]!. Change nothing else.

## Context
None needed.

## Tests
packages/shared/src/labels.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
