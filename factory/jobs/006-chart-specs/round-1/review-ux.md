VERDICT: CHANGES

## Required changes

1. `packages/web/src/Chart.tsx:170-188`: value labels print on top of each other when one value is small compared with the range. The labels for the highest value, 0 and the lowest are always drawn at their exact y. With a highest value of $3,000 and a lowest of -$100 (an ordinary "net by month" chart with one slightly negative month), "$0.00" and "-$100.00" are about 6 units apart in 12px text, so neither can be read. The mirror case (a small positive month, large negative ones) does the same to the highest value and "$0.00".
   Fix: keep the highest and lowest labels, and leave out the "$0.00" text (the zero line stays) when it is within about 14 units of either, or move the labels apart. If both values are tiny next to each other, keep the more extreme one. Add a test with `[300000, -10000]`.

## Suggestions

- `packages/mcp/src/server.ts:79` (`save_chart` description): with `chartId` the whole spec is replaced, but "changes one" reads like a partial update. An agent renaming a chart and omitting `category`, `merchant` or `months` would silently drop the filter or reset the period to 12. Add "Send every setting again (get them from list_charts): the chart is replaced."
- `packages/shared/src/schemas.ts:108-118`: the `refine` calls for title, show, category and merchant have no message, so the agent gets only "Invalid input". Give each one a message, such as "transfer, card_payment and loan_payment are never money in or out".
- `packages/web/src/ChartsSection.tsx:216`: after Remove, the focused button disappears with its figure. Moving focus to the "Charts" heading (made focusable with `tabIndex={-1}`) would keep keyboard and screen reader users in place.
- `packages/web/src/ChartsSection.tsx:188,216`: two charts may share a title (for example a bar and a line version), giving two identical "Remove chart <title>" buttons under near-identical headings. Adding the chart type or grouping to the note would tell them apart.
- `packages/web/src/ChartsSection.tsx:120`: the rest row's key `"__rest__"` can collide with a merchant of that name. An index-based or prefixed key avoids it.
- In bar charts with several series, colour is the only thing in the drawing that tells them apart. The fixed order and the numbers table make this tolerable. A `<title>` on each bar (month, series, amount) would also give mouse users exact values.
