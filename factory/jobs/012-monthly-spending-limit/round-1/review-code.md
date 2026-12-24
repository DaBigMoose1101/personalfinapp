VERDICT: CHANGES

`npm test` passes (81 files, 1863 tests). The calculation matches the spec; I found no wrong figures, and money stays integer cents.

## Required changes

1. `packages/web/src/SpendingLimitSection.tsx` (`LimitSummary`, about lines 623-662): the rewrite collects the `<p>` elements in an array without `key` props and returns `<>{paragraphs}</>`. React logs `Each child in a list should have a unique "key" prop. Check the render method of SpendingLimitSection. It was passed a child from LimitSummary.` on every dashboard render that has a limit. This is new in this diff. Tests pass because the warning is hidden by default; reproduce with `npx vitest run packages/web/src/spending-limit.test.tsx --disableConsoleIntercept`. Fix: go back to the fragment form main had, with `{shortfallCents === 0 && <p ...>}` first, then the daily/weekly `<p>`, `{shortfallCents > 0 && <p ...>}` and the note.

## Suggestions

- `packages/shared/src/spending-limit.ts` `limitItems` (lines 108-169): the only change needed was the end date, but the body now repeats the done/expected loop for `found` and `saved`. main had an `addItemEntries(item, kind)` helper that did both; restoring it (with `periodEnd`) avoids the two copies drifting apart.
- `packages/shared/src/spending-limit.ts` lines 336-348: `noNegZero` does nothing, as sums starting at 0 and `otherSpending` never give -0. It can go.
- `packages/shared/src/reports.ts` `spendingLimitReport`: the body was restructured (`sl`, nested ternary) where only three lines needed to change. The earlier early-return form was easier to read.
