VERDICT: CHANGES

Checked by building the page and rendering it in headless Firefox with the sample set, and with long names and large amounts, at 1000px and in a 320px frame. Dark mode could not be rendered that way (every shot came out light); it was checked by reading the CSS only.

## Required changes

1. `packages/web/src/TransactionsSection.tsx:56` (with `packages/web/src/styles.css:102`): dates in the transaction table wrap onto two lines ("Dec 22," / "2026") on every row, even at full desktop width with ordinary sample data. At 320px they wrap onto three ("Dec" / "22," / "2026"). This roughly doubles the height of most rows and makes the date column hard to scan. Fix: keep the date on one line, for example `<td className="date">` with `.date { white-space: nowrap; }`. The table already scrolls inside its container when space runs short.

## Suggestions

- `packages/web/src/styles.css:99`: with `overflow-wrap: normal`, one long bank description without spaces (49 characters in my test) stretches the whole Transactions table and pushes Account and Amount out of view, even at desktop width. Sample data has no such string, but real bank text will. Consider a class on the description cell with `overflow-wrap: anywhere; min-width: 12rem`.
- `packages/web/src/CashFlowSection.tsx:48`: at 320px the month names wrap ("December" / "2026 (so" / "far)"). `white-space: nowrap` on the month name, leaving "(so far)" free to wrap, would read better.
- `packages/web/src/styles.css:102`: at 320px, Balance, Net and Amount all start off screen; only horizontal scrolling reveals them. This meets the spec, but smaller cell padding below about 30rem would bring more of the figures into view.
