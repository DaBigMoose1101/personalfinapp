VERDICT: PASS

## Required changes

None.

Round 1, all three fixed:

1. Unstyled `h3`: fixed by the `h3` rule in `styles.css` (1rem, below `h2`).
2. Lowest point and warning: both have the `total` class, which also gives space above the table.
3. Wrapping dates: `date` class on the date cells of all three tables.

The round 1 suggestion on long bank names is done too (`name-cell`).

Checked in headless Firefox at 375px and 900px, using a static mock of the new markup with the branch's `styles.css` (not the running app): headings rank correctly, dates and amounts stay on one line, long names wrap in a readable column, and wide tables scroll inside their box.

## Suggestions

- `packages/web/src/ForecastSection.tsx:84`: at narrow widths "Cash left", the most important column, is off-screen until the table is scrolled. Placing it right after "By" would keep it in view, but the spec fixes the column order, so leave it unless that changes.
