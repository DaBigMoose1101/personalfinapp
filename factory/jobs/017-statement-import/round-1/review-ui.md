VERDICT: CHANGES

Reviewed from the source and CSS. A headless browser screenshot produced no image, so nothing was checked visually in a browser.

## Required changes

1. `packages/web/src/ImportSection.tsx:58-93, 135-182`: label text touches its control. JSX drops the newline between the text and the `<select>`/`<input>`, so Account, Name, Bank, Type, Balance now, Date column, Description column, Amounts are in, Amount column, Positive amounts are, Money out column and Money in column render with no space. "Statement file" and the Export form have one. Fix: add `{" "}` after each label text.

2. `packages/web/src/styles.css:535` (`.import-form`): long names widen the page at narrow widths. A select is as wide as its longest option ("name (institution)" up to about 120 characters, or an unlimited CSV header cell), and the label, a flex item with `min-width: auto`, cannot shrink. Fix: `.import-form label { min-width: 0; max-width: 100%; overflow-wrap: anywhere; }` and `.import-form select { max-width: 100%; }`.

3. `packages/web/src/ImportSection.tsx:216`: the "Amount" header is left-aligned over a right-aligned column. Fix: `<th className="amount">`, as in the other tables.

4. `packages/web/src/ImportSection.tsx:238-241`: the preview cells skip the table conventions. The date can wrap over two or three lines when narrow. A long unbroken bank description (up to 200 characters, and `table` sets `overflow-wrap: normal`) pushes Amount and Direction far out of view. Fix: `className="date"` on the date cell and `className="name-cell"` on the description cell.

5. `packages/web/src/ImportSection.tsx:265`: "Show more" sits inside the bordered `.table-scroll` box, flush against its edges, and scrolls sideways with the table. The Transactions table puts it below the box. Fix: return a fragment and place the button after the `div`, where `section > button` gives it its margin.

6. `packages/web/src/ImportSection.tsx:487-497`: the PDF "Statement end date" label is outside any form row. It is an inline element followed by a paragraph with no margin, so the summary or alert butts against the date field. Fix: wrap it in `<div className="import-form">`.

7. `packages/web/src/ImportSection.tsx:298-322`: "Past imports" is a bare `<ul>` with default bullets and no row spacing, so the padded "Remove" buttons of consecutive rows stack with no gap and wrapped text runs into them. Other lists with per-row buttons (banks, rules) use the `.rules` card style. Fix: `<ul className="rules">`, with the description in its own element (for example a `<span>`) beside the button.

## Suggestions

- `ImportSection.tsx:525`: give the summary `<p>` a bottom margin (`className="note"`, or a class like `.total` if the in and out totals should stand out) so it does not touch the table.
- `ImportSection.tsx:245`: the direction select could use `white-space: nowrap` on its cell, or the row could use a narrower padding, to leave the description more room on phones.
