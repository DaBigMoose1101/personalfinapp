VERDICT: CHANGES

## Required changes

1. `packages/web/src/ReceiptsSection.tsx:214` (nested candidate `<ul>` in `ReceiptChoiceItem`) with `packages/web/src/styles.css:276-300` (`.rules li` rules).
   The candidate `<ul>` is a shrink-to-fit flex item in the card's wrapping row. At desktop width "None of these" therefore sits to the right of the candidate list, centered between the two "This one" rows, as if it belonged to them, while "Reject" drops alone to the line below. The list also keeps the browser's 40px indent.
   Fix: give the nested list its own line and no indent, e.g. `.rules li ul { flex-basis: 100%; margin: 0; padding: 0; }`. "None of these" and "Reject" then sit together below the list. The nested `li` picks up the outer padding and divider from `.rules li`; keep or reduce that as you like.

2. `packages/web/src/styles.css:612` (`.receipt-note`), used at `packages/web/src/TransactionsSection.tsx:177`.
   The subject is email text of up to 200 characters, and `table` sets `overflow-wrap: normal`. A subject with a long unbroken token (order number, URL) widens the Description column and pushes Category, Account and Amount out of view, at desktop width as well as on a phone.
   Fix: `.receipt-note { overflow-wrap: anywhere; min-width: 10rem; }`. The min-width keeps the column from collapsing to a few characters; at 390px an ordinary receipt line already wraps to six lines. Keep the button's `overflow-wrap: normal`, as `.rules li button` does.

## Suggestions

- `ReceiptsSection.tsx:28`: merchant, amount and date are one plain line with the same weight as the email subject. Bolding that first line (as `.merchant` does) would separate the receipts and make the amount easier to find.
- `styles.css:612`: the receipt line in the table is secondary text; `color: var(--muted)` would match `.note` and `.chat-tool`.
- `TransactionsSection.tsx:104`: the full-size button makes rows with a receipt much taller than others. A smaller padding (`0.25rem 0.5rem`, as `select` uses) would fit the table better.

Checked with a static mock of the markup and `styles.css` in headless Firefox at 1000px and 390px. Money and date formatting match the rest of the dashboard.
