target: packages/shared/src/reports.ts
markers: categories-report

## Functions
```ts
/**
 * The categories and the user's past choices: { builtIn: a copy of CATEGORIES, yours: a copy of
 * `yours`, totalMerchants, merchants }. merchants comes from merchantChoices(sources), only the
 * one equal to input.merchant if that is given, at most MAX_CHOICE_MERCHANTS; totalMerchants is
 * the count before that cut. Each is { use, conflicting, rule, yourChoices: choices, untrusted:
 * { merchant } }. The merchant appears only inside `untrusted`. Changes none of its inputs.
 */
export function categoriesReport(
  sources: LabelSources,
  yours: Category[],
  input: CategoriesInput,
): CategoriesReport {
  throw new Error("not implemented");
}
```

## Context
merchantChoices(sources): packages/shared/src/labels.ts. CategoriesReport, MAX_CHOICE_MERCHANTS are in this file. CategoriesInput is { merchant?: string }.

## Tests
describe("categoriesReport") in packages/shared/src/reports.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly.

