VERDICT: CHANGES

## Required changes

1. `packages/web/src/GlanceSection.tsx:124-125` (with `packages/web/src/styles.css`): the "This week: ..." paragraph sits flush against the top border of the table. `p` has `margin: 0`, `.table-scroll` has no top margin, and the only gap rule is `.table-scroll + p` (below a table). So the first thing on Home has 0.5rem under its heading and under its table, but none between the sentence and the box. Elsewhere, text above a table has a gap (`.note` and `.total` have `margin-bottom: 0.5rem`, `h3` has its own). Fix with a scoped rule, such as `section[aria-labelledby="glance-heading"] p + .table-scroll { margin-top: 0.5rem; }`. Do not add `className="note"` to this paragraph: `glance.test.tsx` takes the first `p.note` to be the bank data line.

## Suggestions

- `GlanceSection.tsx:120-125`: "Left this week" / "Over budget" is the number the user comes for, but it has the same weight as the other rows. Giving that row (label and amount) `font-weight: 600` through a class would make it stand out. The words already carry the meaning, so no color is needed.
- Without a budget, the "There is no weekly budget..." paragraph and the muted "Newest bank data" line stack with no gap. The same scoped CSS could add `p + p { margin-top: 0.5rem; }`, as `debt-payoff-heading` does.

Checked and fine: the table uses the existing `table-scroll` and `amount` styles (right-aligned, tabular figures, no wrap), dates and money use `formatDay` and `formatCents`, over budget is told in words, and long labels can wrap at narrow widths.
