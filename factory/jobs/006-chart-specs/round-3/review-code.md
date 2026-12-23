VERDICT: PASS

`npm test`: type check and 1097 tests pass (50 files); the worktree is clean afterwards.

The round-2 required change (highest and lowest labels overlapping when all values are negative)
is fixed in `packages/web/src/Chart.tsx`. The highest label moves to `lowestY - LABEL_GAP` when
the two would be closer than that. The lowest is then at the bottom of the plot and zero at the
top, so the moved label has room and cannot run into either. The case where the highest is also
near zero still uses the zero-line rule. Mixed-sign, all-positive and all-zero charts are
unaffected. The new cases in `charts.test.tsx` include the `[-490000, -500000]` example, and
their spacing assertion would fail without the fix. The doc comment matches the code.

## Required changes

None.

## Suggestions

- `packages/web/src/charts.test.tsx`, "keeps value labels apart": the assertions sort the y
  positions, so they would still pass if the highest label were put 14 units below the lowest.
  Asserting that a larger value has a smaller y would cover that.
- `packages/shared/src/charts.ts` (`groupPoints`): the double label lookup noted in round 2 remains.
