VERDICT: CHANGES

Earlier rounds: round 4 required nothing; the round 1 fixes (rule list wrapping, bold merchant, spending total) are still in `styles.css`.

**Required changes**

1. `packages/web/src/styles.css:168` (`<select className="category">`, `TransactionsSection.tsx:47`; no `.category` rule exists): a closed select is as wide as its longest option, and every row's select lists every user category (names up to 40 characters). One long name therefore widens the Category column on every row, including rows showing "Dining". Rendered at 1000px with a 38-character name ("Children school trips and after care fees"), each select grows from about 108px to 335px, Description and Account wrap onto two lines, and the Amount column is cut off behind a horizontal scroll ("-$1,23"). Without it the table fits. Fix: cap the control, for example `select.category { max-width: 12rem; }` (built-in names still fit), then check at desktop width with a 40-character name and a large amount.

**Suggestions**

- `styles.css:114`: an unbroken 40-character category name in the spending table's row header cannot wrap (`table { overflow-wrap: normal }`), which pushes Share and Amount into horizontal scroll on narrow screens. `tbody th { overflow-wrap: anywhere; }` scoped to that table would avoid it.
- `styles.css:263`: the "Your categories" chips have nearly the same border, radius and fill as buttons but do nothing when clicked. A pill radius or no fill would read as a list.

Checked with static mockups using the real `styles.css`, in headless Firefox (light theme) at 360px and 1000px.
