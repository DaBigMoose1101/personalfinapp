VERDICT: CHANGES

`npm test`: type check and 1094 tests pass (50 files); the worktree is clean afterwards.

Both round-1 required changes are fixed:
1. `saveChart` reads the data once, before any write, and computes `hasData` there. The new
   damaged-file test (new and replace, four files) would fail on the old order.
2. `GroupTable` keys are `name:<name>`, `none`, `rest`. The `__rest__` test would fail on the old keys.

The doc-comment and left-margin suggestions were also taken. One case of the label suggestion
is still open and is now a required change.

## Required changes

1. `packages/web/src/Chart.tsx:189-222` (value labels in `Chart`): when every value is negative,
   the "highest" and "lowest" labels can be drawn on top of each other. The adjustment only
   separates a label from the zero line, never the two non-zero labels from each other.
   Example: `show: ["net"]`, two months of -$4,900 and -$5,000. The scale is -500000..0, so the
   labels sit at y=220 and y=224, 4 units apart, and both amounts are unreadable. Both are far
   from zero (y=24), so neither is moved. The builder's test case "all negative, one near zero"
   (`[-2000, -500000]`) only covers the zero-line rule.
   Fix: when the highest value is negative and its y is within `LABEL_GAP` of the lowest's,
   put the highest label at `lowestY - LABEL_GAP` (there is room: zero is at the top of the plot).
   Add `[-490000, -500000]` to the "keeps value labels apart" cases in `charts.test.tsx`.

## Suggestions

- `packages/shared/src/charts.ts` (`groupPoints`): the label is looked up twice per transaction
  (inside the `category` branch and again below it). One lookup before the branch would do.
