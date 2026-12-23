target: packages/shared/src/labels.ts
markers: merchant-choices

## Functions
```ts
/**
 * The user's past choices, one item per merchant (cleanMerchant of the transaction; null ones
 * left out) that has an approved rule or at least one transaction whose stored label has setBy
 * "user". Agent labels never count. `choices` counts the user's labels per category, sorted by
 * count (most first), then category (plain <). `rule` is sources.rules[merchant] or null (a
 * merchant with a rule is listed even if no transaction has it). `use` is the rule if there is
 * one, else the only category in `choices`, else null. `conflicting` is true if there is no rule
 * and `choices` has more than one category. Sorted by merchant (plain <). Look records up with
 * Object.hasOwn and group with a Map (merchants such as "constructor" are safe). Changes none of
 * its inputs.
 */
export function merchantChoices(sources: LabelSources): MerchantChoice[] {
  throw new Error("not implemented");
}
```

## Context
MerchantChoice, LabelSources, cleanMerchant are in this file. Category is a string.

## Tests
describe("merchantChoices") in packages/shared/src/labels.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.
noUncheckedIndexedAccess is on: add ! after Object.hasOwn checks and indexed reads.
