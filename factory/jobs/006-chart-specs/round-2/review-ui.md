VERDICT: CHANGES

Checked by rendering ChartsSection with sample data in headless Firefox, light mode, at 900px and in a 380px frame.

Round 1:
- 1 (value labels overlap): partly fixed. Labels near zero are now separated; the highest and lowest can still collide (below).
- 2 (large negative labels clipped): fixed. "-$12,345,678.90" shows in full.
- 3 (long merchant names push amounts out of view): fixed. Names wrap and Amount stays visible at 380px.

## Required changes

1. packages/web/src/Chart.tsx:192 - When every value is negative and the highest is close to the lowest, their labels print on top of each other, because a label is only moved when it is near the zero line. A net chart with months of -$2,000.00, -$2,050.00 and -$2,100.00 draws "-$2,000.00" and "-$2,100.00" as one unreadable block (any spread under about 7% does this). This is the remainder of round 1 point 1. The case is narrow and the fix small: when the highest is negative and its y is less than LABEL_GAP from the lowest's, put the highest label at (lowest y - LABEL_GAP). Add [-200000, -210000] to the "keeps value labels apart" cases in charts.test.tsx:94. The doc comment's "So they never overlap" then holds.

## Suggestions

- At 380px the drawing opens scrolled to the left, so the newest months are off screen. Starting the scroll at the right, or a smaller min-width for `.chart`, would show them.
- At 380px a long merchant name breaks inside words ("NEIGHBORH / OOD"). A slightly wider minimum for the name column, or a narrower Size bar, would reduce this.
- Carried over from round 1: line swatches in the legend (dashed for net) for line charts.
