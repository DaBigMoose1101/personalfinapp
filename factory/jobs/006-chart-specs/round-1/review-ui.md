VERDICT: CHANGES

Checked by rendering ChartsSection with sample data in headless Firefox at 900px and 380px (light mode). Dark mode was checked from the CSS only.

## Required changes

1. packages/web/src/Chart.tsx:186 - Value labels print on top of each other when two labelled values are close on the scale. With in/out around $5,000 and one month's net at -$100, "$0.00" and "-$100.00" are unreadable; with all-negative net, "-$20.00" and "$0.00" merge into what reads as "-$$0.00". A small negative net beside large in and out is ordinary data. Fix: keep the zero label where it is and, when another label is within about 14 SVG units of it, move that one away (highest up, lowest down), making sure it stays inside the viewBox (add top/bottom margin if needed). Add a test with values [500000, -10000] and one with all values negative.

2. packages/web/src/Chart.tsx:10 - Large value labels are cut off at the left edge of the drawing. "-$12,345,678.90" renders as "$12,345,678.90": the minus sign is clipped, so a loss reads as a gain. The space is 84 units, so negatives from about -$1,000,000.00 are affected. Fix: widen PLOT.left (and narrow PLOT.width) to fit at least "-$100,000,000.00" at 12px (about 115 units), or derive it from the longest label.

3. packages/web/src/ChartsSection.tsx:140 (with styles.css, .chart-card rules) - A long merchant name in a merchant chart pushes the Size and Amount columns completely out of view, even at 900px. Only the names show, and the amounts, the point of the chart, need a sideways scroll. This happens with a name containing spaces (about 90 characters) and with an unbroken one. Fix: let the name cell wrap, for example `.chart-card tbody th { overflow-wrap: anywhere; }` (give it a sensible min-width, such as 8rem, so short names do not break mid-word), and confirm Amount stays visible at about 380px.

## Suggestions

- At 380px, "August 2026" and similar wrap onto two lines in the numbers table; `white-space: nowrap` (as `.date` does) on the month cells would keep rows even.
- The net legend swatch is a solid square while the net line is dashed, and in and out lines differ by color only. A short line swatch (dashed for net) for line charts would tie the legend to the drawing.
- Value labels sit with their baseline on the value; `dominant-baseline="middle"` would line them up with the zero line.
- The open numbers table touches the "Show the numbers" summary, and the chart box touches it too when there is no legend; a small margin on `.chart-card details` would match the spacing elsewhere.
