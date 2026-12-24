VERDICT: CHANGES

## Required changes

1. `packages/web/src/ForecastSection.tsx:84` and `:90` (styles in `packages/web/src/styles.css`): these are the app's first `<h3>`s and nothing styles them. Browser defaults give 1.17em (about 18.7px), which is larger than the `h2` at 1.125rem (18px), so "What this assumes" and "Expected in the next 30 days" outrank "Cash forecast". Fix: add an `h3` rule smaller than `h2`, for example `h3 { font-size: 1rem; margin: 1rem 0 0.5rem; }`.

2. `packages/web/src/ForecastSection.tsx:54-55`: the lowest point, the key figure of the section, is plain body text, no stronger than the assumptions. Global `p { margin: 0 }` also leaves this line (or the "You could run short of cash." line) touching the top border of the table. Fix: give the lowest-point `<p>` the existing `total` class, as in `SpendingSection`, and leave space below the warning when it shows (for example by giving it `total` too, or a small class with `margin-bottom: 0.5rem`), so the warning also stands out in weight and not by color.

3. `packages/web/src/ForecastSection.tsx:71`, `:104`, `:160`, `:161`: date cells lack the existing `date` class (`white-space: nowrap`, used in `TransactionsSection.tsx:117`). At narrow widths, with five and six column tables and nowrap amounts, "Jan 1, 2027" breaks over two or three lines. Fix: add `className="date"` to the date `th`/`td` in all three tables.

## Suggestions

- `ForecastSection.tsx:105` and `:151`: a long bank name with no spaces cannot wrap (`table { overflow-wrap: normal }`) and pushes the amounts out of view behind a horizontal scroll. A name-cell class like the `.chart-card tbody th` rule (`min-width: 8rem; overflow-wrap: anywhere`) would keep them visible.
