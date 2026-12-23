VERDICT: CHANGES

Checked by rendering the new components with sample data and the real styles.css in headless Firefox, at 360px and 800px (light theme only; dark theme judged from the CSS).

## Required changes

1. `packages/web/src/styles.css:199-215` (`.rules li`): a long merchant name with no spaces does not wrap at 360px. In both "Suggested rules" and "Your rules" it runs past the card and off the screen, so the page scrolls sideways and the end of the name is lost. These are flex items with `min-width: auto`, and the body's `overflow-wrap: break-word` does not shrink their minimum width. Fix: add `.rules li > * { min-width: 0; overflow-wrap: anywhere; }` (keep the buttons whole, for example with `.rules li button { overflow-wrap: normal; }`).

2. `packages/web/src/RulesSection.tsx:79-81` with `styles.css` `.note`: in "Your rules" rows the count ("12 transactions") sits visibly higher than the merchant, category and button, because `.note` adds `margin-bottom: 0.5rem` inside a centered flex row. Merchant and category are also identical plain text half a rem apart, so "Acme  Dining" reads as one business name. Fix: `.rules li .note { margin-bottom: 0; }`, and set the merchant apart (give its span a class with `font-weight: 600`, or put the category and count together in the muted style).

3. `packages/web/src/SpendingSection.tsx:62` (`<p>Total: ...`): the month's total, the main number of the section, is plain body text with no space below it, touching the top border of the table. Fix: give it a class with a larger or bolder figure (for example `font-size: 1.25rem; font-weight: 600; font-variant-numeric: tabular-nums`) and `margin-bottom: 0.5rem`. The same spacing should apply to "No spending this month."

## Suggestions

- Category cells: the select's text sits about 4-5px below the text in the other cells of the row (`vertical-align: top` plus the select's border and padding). A small negative block margin on `select.category` would line them up and keep rows shorter.
- Save line: an error looks exactly like "Saving..." or "Saved". The words carry the meaning, but a bolder weight or a heavier top border on `[role="alert"]` would make a failed save harder to miss.
