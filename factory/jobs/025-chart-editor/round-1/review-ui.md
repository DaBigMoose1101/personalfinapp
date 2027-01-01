VERDICT: CHANGES

Paths are under `packages/web/src/`. Points 1-3 were confirmed with a headless Firefox screenshot of a static mock of the new DOM, using this branch's `styles.css`.

## Required changes

1. `ChartsSection.tsx:447` (with `styles.css:374`): the "Add a chart" button has no space below it. The first chart's title (or the "No charts yet" note) touches the button's bottom edge, so the button reads as part of that chart. `.chart-card` has no top margin, and before this diff nothing sat between the heading and the first card. Fix: give the button bottom space, for example `section[aria-labelledby="charts-heading"] > button { margin-bottom: 1rem; }`, and check the no-charts note too.

2. `CashFlowSection.tsx:105` and `:147`: when Show is a single value (Money in, Money out or Net) there is no legend, so the chart box and the table box touch with 0px between them and their borders double up. Fix: add `.table-scroll + .table-scroll { margin-top: 0.75rem; }`, or an equivalent rule scoped to this section.

3. `ChartsSection.tsx:360` (with `styles.css:384` and `.bank-confirm` at `styles.css:609`): the remove confirmation is a flex item in `.chart-actions`, which uses `align-items: flex-end`. "Edit" ends up stranded to the left of the bordered box, near its bottom and 0.75rem below its edge (the box's `margin-bottom`), looking unrelated to either. Fix: put the confirmation on its own row, for example `.chart-actions .bank-confirm { flex-basis: 100%; margin-bottom: 0; }`, so that "Edit" sits on a line by itself above it.

## Suggestions

- `ChartForm.tsx:58-77`: the preview has no visible boundary or "Preview" label, only an aria-label. With several forms or charts open it looks like another saved chart. A border or a small muted "Preview" line would separate it.
