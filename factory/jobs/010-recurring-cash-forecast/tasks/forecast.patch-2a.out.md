# patch forecast.patch-2a

target: packages/shared/src/forecast.ts
markers: group-by-name, match-cadence, days-of-month, scheduled-dates

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix TypeScript type errors caused by `noUncheckedIndexedAccess` being enabled in tsconfig.
The errors are on specific lines where indexed access or array destructuring might return `undefined`.
The fix is to add `!` (non-null assertion) to those specific lines.

Let's look at each function and the lines mentioned:

1. `group-by-name`:
   `const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id].category : null;`
   Fix: `data.labels[tx.id]!.category`

2. `match-cadence`:
   `gaps.push(dayNumber(dates[i]) - dayNumber(dates[i - 1]));`
   Fix: `dates[i]!` and `dates[i - 1]!`

3. `days-of-month`:
   `const day = Number(dates[i].split('-')[2]);`
   Fix: `dates[i]!`

4. `scheduled-dates`:
   `const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));` -> Wait, the error says `scheduled-dates: const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));` but `month` and `year` are numbers. Actually, the error in the brief says:
   `scheduled-dates: const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));`
   `scheduled-dates: const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();`
   `scheduled-dates: const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));`
   `scheduled-dates: month++;`
   `scheduled-dates: if (month > 12) {`
   `scheduled-dates: year++;`

   Wait, these aren't indexed accesses. Let's look closely at the `scheduled-dates` code:
   ```ts
   const [lastYear, lastMonth] = lastDate.split('-').map(Number);
   ```
   This destructuring might be the issue, or maybe `lastDate.split('-')` returns `string[] | undefined`? No, `split` returns `string[]`. But with `noUncheckedIndexedAccess`, array destructuring from `.split('-')` might not be the issue. Wait, the brief says:
   `scheduled-dates: const [lastYear, lastMonth] = lastDate.split('-').map(Number);` is not listed, but maybe `lastDate.split('-')` is fine.
   Actually, the errors listed for `scheduled-dates` are:
   - `const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));` -> This doesn't have an index. Wait, `year` and `month` are `number`. Why would TS complain?
   Ah, maybe `lastDate.split('-')` returns `(string | undefined)[]`? No.
   Let's re-read carefully:
   "TS errors are on these lines:
   scheduled-dates: `const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));`
   scheduled-dates: `const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();`
   scheduled-dates: `const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));`
   scheduled-dates: `month++;`
   scheduled-dates: `if (month > 12) {`
   scheduled-dates: `year++;`"

   Wait, this is weird. `month` and `year` are just numbers. Why would TS complain about `month++` or `year++`?
   Maybe the code in the repo is slightly different? Or maybe `year` and `month` are inferred as `number | undefined`?
   Let's look at: `const [lastYear, lastMonth] = lastDate.split('-').map(Number);`
   `lastDate.split('-')` returns `string[]`. `.map(Number)` returns `number[]`. Destructuring `[lastYear, lastMonth]` gives `number | undefined` for each because `number[]` elements are `number | undefined` under `noUncheckedIndexedAccess`. So `year` and `month` are `number | undefined`.
   That's why `month++` and `year++` fail, and passing them to `Date.UTC` fails.
   So I need to add `!` to `lastYear` and `lastMonth` in the destructuring: `const [lastYear!, lastMonth!] = ...`? No, you can't put `!` on a destructuring variable declaration in TS. You have to do `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` or `const [lastYear, lastMonth] = (lastDate.split('-').map(Number) as number[]);` but the instruction says: "Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used (for example `dates[i]!`, `data.labels[tx.id]!.category`, `const lastYear = parts[0]!;`). Change nothing else."

   Actually, the instruction says: `const lastYear = parts[0]!;` as an example. So I should probably change the destructuring to:
   `const parts = lastDate.split('-').map(Number);`
   `const [lastYear, lastMonth] = [parts[0]!, parts[1]!];`
   Or just `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` (asserting the array itself is non-null, which doesn't help with elements).
   Wait, the instruction says: "Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used".
   Let's just do:
   `const parts = lastDate.split('-').map(Number);`
   `const [lastYear, lastMonth] = [parts[0]!, parts[1]!];`
   But that changes the structure. Maybe simpler:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number);`
   `const year = lastYear!;`
   `let month = lastMonth!;`
   But the original code uses `lastYear` and `lastMonth` directly. I'll stick to the original variable names but add `!` where they are used, or assert the array.
   Actually, TS allows `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` but that asserts the array, not elements.
   Better: `const [lastYear, lastMonth] = lastDate.split('-').map(Number);` -> `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` doesn't fix element types.
   How about `const [lastYear, lastMonth] = lastDate.split('-').map(Number) as number[];`? The prompt says to use `!`.
   Let's look at the example: `const lastYear = parts[0]!;`
   So I will change:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number);`
   to:
   `const parts = lastDate.split('-').map(Number);`
   `const [lastYear, lastMonth] = [parts[0]!, parts[1]!];`
   Wait, that's a bit verbose. I can just do:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` -> no.
   Actually, I can just add `!` to the variables when used, but they are declared with `let` or `const`? In the code: `let year = lastYear; let month = lastMonth;`
   If I change `const [lastYear, lastMonth] = lastDate.split('-').map(Number);` to `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` it doesn't fix element types.
   I'll just do:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number);`
   `const year = lastYear!;`
   `let month = lastMonth!;`
   But the original code says:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number);`
   `let year = lastYear;`
   `let month = lastMonth;`
   I'll change it to:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number);`
   `const year = lastYear!;`
   `let month = lastMonth!;`
   Wait, the prompt says "Add a non-null assertion `!` to each indexed or destructured value on those lines and wherever it is used".
   Maybe I should just do:
   `const [lastYear, lastMonth] = lastDate.split('-').map(Number)!;` -> no.
   Actually, `lastDate.split('-')` returns `string[]`. Under `noUncheckedIndexedAccess`, `string[]` elements are `string | undefined`. `.map(Number)`

### Tool write_function

```
{"marker":"group-by-name","code":"/**\n * Groups the transactions that move cash. Pending ones count. For each transaction of\n * data.transactions (any order):\n * - effect = cashEffect(type of its account, amountCents, its label or null); skip it if 0;\n * - skip a positive effect on a \"credit\" account (a refund);\n * - name = nameOf(tx); skip it if null;\n * - direction is \"in\" for a positive effect, \"out\" for a negative one.\n * Group by exact name AND direction, with a Map (names are bank text such as \"constructor\"; never a\n * plain object's keys). A label is data.labels[tx.id].category only if Object.hasOwn(data.labels, tx.id).\n * Each group:\n * - ids: the ids of ALL its transactions;\n * - category: that of its newest labeled transaction (by date, then the larger id), or null;\n * - occurrences: its transactions on one date merged into one, with amountCents = Math.abs of the\n *   summed effects; sorted by date ascending; only the newest MAX_OCCURRENCES.\n * Groups may be returned in any order. Changes none of its inputs.\n */\nfunction groupByName(data: DataSet): NameGroup[] {\n  const map = new Map<string, {\n    name: string;\n    direction: Direction;\n    items: { tx: Transaction; effect: number; category: Category | null }[];\n  }>();\n\n  for (const tx of data.transactions) {\n    const account = data.accounts.find(a => a.id === tx.accountId);\n    const accountType = account?.type;\n    const category = Object.hasOwn(data.labels, tx.id) ? data.labels[tx.id]!.category : null;\n\n    const effect = cashEffect(accountType, tx.amountCents, category);\n    if (effect === 0) continue;\n\n    // Skip positive effect on credit account (a refund)\n    if (effect > 0 && accountType === \"credit\") continue;\n\n    const name = nameOf(tx);\n    if (!name) continue;\n\n    const direction: Direction = effect > 0 ? \"in\" : \"out\";\n    const key = direction + \"\\n\" + name;\n\n    if (!map.has(key)) {\n      map.set(key, { name, direction, items: [] });\n    }\n    map.get(key)!.items.push({ tx, effect, category });\n  }\n\n  const result: NameGroup[] = [];\n\n  for (const [key, { name, direction, items }] of map.entries()) {\n    // ids: all transaction ids\n    const ids = items.map(i => i.tx.id);\n\n    // category: newest labeled transaction (by date, then larger id)\n    let category: Category | null = null;\n    let newestLabeled: { date: string; id: string } | null = null;\n    for (const item of items) {\n      if (item.category !== null) {\n        if (newestLabeled === null ||\n            item.tx.date > newestLabeled.date ||\n            (item.tx.date === newestLabeled.date && item.tx.id > newestLabeled.id)) {\n          newestLabeled = { date: item.tx.date, id: item.tx.id };\n          category = item.category;\n        }\n      }\n    }\n\n    // occurrences: transactions on one date merged, amountCents = Math.abs(summed effects)\n    const dateMap = new Map<string, number>();\n    for (const item of items) {\n      const existing = dateMap.get(item.tx.date) || 0;\n      dateMap.set(item.tx.date, existing + item.effect);\n    }\n\n    const occurrences: Occurrence[] = [];\n    for (const [date, sum] of dateMap.entries()) {\n      occurrences.push({ date, amountCents: Math.abs(sum) });\n    }\n\n    // Sort by date ascending\n    occurrences.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));\n\n    // Only newest MAX_OCCURRENCES\n    const trimmed = occurrences.slice(-MAX_OCCURRENCES);\n\n    result.push({ name, direction, category, ids, occurrences: trimmed });\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 89 lines between the group-by-name markers; still to write: match-cadence, days-of-month, scheduled-dates
```

### Tool write_function

```
{"marker":"match-cadence","code":"/**\n * The first cadence of CADENCES (in order) that fits these dates (ascending, no duplicates), or null.\n * `fitting` is how many of the occurrences have a fitting amount; it must reach the cadence's\n * `minimum`. Every gap g (days between neighbors, with dayNumber) must be from minGap to maxGap,\n * both included. With n = the number of gaps and total = the sum of the gaps, also:\n * - \"two-weeks\": total is within 1 of 14 * n;\n * - \"half-month\": the mean gap is from 14.5 to 16, inclusive (compare 2 * total >= 29 * n and\n *   total <= 16 * n).\n */\nfunction matchCadence(dates: string[], fitting: number): Cadence | null {\n  const n = dates.length - 1;\n  if (n <= 0) return null;\n\n  // Calculate gaps\n  const gaps: number[] = [];\n  for (let i = 1; i < dates.length; i++) {\n    gaps.push(dayNumber(dates[i]!) - dayNumber(dates[i - 1]!));\n  }\n\n  for (const cadence of CADENCES) {\n    // Check if fitting count meets minimum\n    if (fitting < cadence.minimum) continue;\n\n    // Check all gaps are within range\n    const allGapsInRange = gaps.every(g => g >= cadence.minGap && g <= cadence.maxGap);\n    if (!allGapsInRange) continue;\n\n    // Special checks for two-weeks and half-month\n    if (cadence.every === \"two-weeks\") {\n      const total = gaps.reduce((a, b) => a + b, 0);\n      if (Math.abs(total - 14 * n) > 1) continue;\n    } else if (cadence.every === \"half-month\") {\n      const total = gaps.reduce((a, b) => a + b, 0);\n      // mean gap is from 14.5 to 16, inclusive\n      // 2 * total >= 29 * n and total <= 16 * n\n      if (2 * total < 29 * n || total > 16 * n) continue;\n    }\n\n    return cadence.every;\n  }\n\n  return null;\n}"}
```

→

```
OK: wrote 43 lines between the match-cadence markers; still to write: days-of-month, scheduled-dates
```

### Tool write_function

```
{"marker":"days-of-month","code":"/**\n * The days of the month an item is scheduled on, from the dates (ascending) its cadence matched on:\n * - \"month\": [the most common day of the month among them]; a tie goes to the tied day seen most\n *   recently;\n * - \"half-month\": the days of the last two dates, ascending;\n * - \"week\" and \"two-weeks\": [].\n */\nfunction daysOfMonth(every: Cadence, dates: string[]): number[] {\n  if (every === \"week\" || every === \"two-weeks\") {\n    return [];\n  }\n\n  if (every === \"half-month\") {\n    // The days of the last two dates, ascending\n    if (dates.length < 2) return [];\n    const lastTwo = dates.slice(-2);\n    return lastTwo.map(d => Number(d.split('-')[2])).sort((a, b) => a - b);\n  }\n\n  // \"month\": the most common day of the month among them; a tie goes to the tied day seen most recently\n  const dayCounts = new Map<number, number>();\n  const lastSeen = new Map<number, number>(); // day -> index of last occurrence\n  for (let i = 0; i < dates.length; i++) {\n    const day = Number(dates[i]!.split('-')[2]);\n    dayCounts.set(day, (dayCounts.get(day) || 0) + 1);\n    lastSeen.set(day, i);\n  }\n\n  if (dayCounts.size === 0) return [];\n\n  // Find the most common day; tie goes to the one seen most recently (largest index)\n  let bestDay = -1;\n  let bestCount = 0;\n  let bestLastSeen = -1;\n  for (const [day, count] of dayCounts.entries()) {\n    const ls = lastSeen.get(day)!;\n    if (count > bestCount || (count === bestCount && ls > bestLastSeen)) {\n      bestDay = day;\n      bestCount = count;\n      bestLastSeen = ls;\n    }\n  }\n\n  return bestDay >= 0 ? [bestDay] : [];\n}"}
```

→

```
OK: wrote 45 lines between the days-of-month markers; still to write: scheduled-dates
```

### Tool write_function

```
{"marker":"scheduled-dates","code":"/**\n * The dates an item is scheduled on after its lastDate, up to `until` (inclusive), ascending, with no\n * duplicates. Late items are NOT moved here.\n * - \"week\" and \"two-weeks\": lastDate plus 7, 14, 21, ... (or 14, 28, ...) days.\n * - \"month\" and \"half-month\": every date whose day of the month is in item.days, starting at least\n *   MIN_DAYS_AFTER_LAST[every] days after lastDate (20 for month, 9 for half-month; that many days\n *   after is allowed). A day a month lacks becomes that month's last day, and two that land on one\n *   date count once.\n *   Examples for \"month\": lastDate 2026-11-30, days [1] gives 2027-01-01, ...; lastDate\n *   2026-12-31, days [31] gives 2027-01-31, 2027-02-28, 2027-03-31, ...\n */\nfunction scheduledDates(item: Schedule, until: string): string[] {\n  const { every, days, lastDate } = item;\n  const lastDay = dayNumber(lastDate);\n  const untilDay = dayNumber(until);\n  const result: string[] = [];\n\n  if (every === \"week\") {\n    for (let day = lastDay + 7; day <= untilDay; day += 7) {\n      result.push(dayDate(day));\n    }\n  } else if (every === \"two-weeks\") {\n    for (let day = lastDay + 14; day <= untilDay; day += 14) {\n      result.push(dayDate(day));\n    }\n  } else {\n    // month or half-month\n    const minDays = MIN_DAYS_AFTER_LAST[every];\n    const startDay = lastDay + minDays;\n\n    // Parse lastDate to get year and month\n    const [lastYear, lastMonth] = lastDate.split('-').map(Number);\n    const year = lastYear!;\n    let month = lastMonth!;\n\n    while (true) {\n      // Check if the first day of this month is beyond until\n      const firstOfMonthDay = new Date(Date.UTC(year, month - 1, 1));\n      const firstOfMonthNum = Math.floor(firstOfMonthDay.getTime() / (1000 * 60 * 60 * 24));\n      if (firstOfMonthNum > untilDay) break;\n\n      const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();\n\n      // Use a Set to deduplicate dates where two days land on the same date\n      const seenInMonth = new Set<string>();\n      for (const d of days) {\n        const effectiveDay = Math.min(d, lastDayOfMonth);\n        const candidateDay = new Date(Date.UTC(year, month - 1, effectiveDay));\n        const candidateNum = Math.floor(candidateDay.getTime() / (1000 * 60 * 60 * 24));\n\n        if (candidateNum >= startDay && candidateNum <= untilDay) {\n          const dateStr = dayDate(candidateNum);\n          if (!seenInMonth.has(dateStr)) {\n            seenInMonth.add(dateStr);\n            result.push(dateStr);\n          }\n        }\n      }\n\n      month++;\n      if (month > 12) {\n        month = 1;\n        year++;\n      }\n    }\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 69 lines between the scheduled-dates markers; all functions written
```

## Stopped: every marker written
