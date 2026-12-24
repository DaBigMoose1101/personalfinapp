VERDICT: CHANGES

## Required changes

1. `packages/web/src/SpendingLimitSection.tsx:106` - "Left to spend is divided by N days." sits flush against the bottom border of the numbers table: `p` has `margin: 0` and `.table-scroll` has no bottom margin, so there is no gap and the sentence reads as stuck to the box. No other section puts text directly after a table, so nothing covers this yet. Fix: give the paragraph the usual 0.5rem gap, for example a `.table-scroll + p { margin-top: 0.5rem; }` rule in `packages/web/src/styles.css` (or a class on this `p`). No inline style.

## Suggestions

- `SpendingLimitSection.tsx:99-102`: "Left to spend" is the result of the table but looks like the other five rows. A heavier weight (600, as in `.total`) or a stronger top border on that row would set it apart.
- `SpendingLimitSection.tsx:106`: since this line explains the table, `className="note"` (muted) would match other explanatory text.

Checked by reading the markup against `styles.css`, not by rendering. Type, table classes, right-aligned tabular amounts and date formatting match the forecast section; gains and losses are carried by the minus sign and words, not color; long names wrap and wide tables scroll.
