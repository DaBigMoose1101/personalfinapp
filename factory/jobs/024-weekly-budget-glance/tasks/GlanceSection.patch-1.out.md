# patch GlanceSection.patch-1

target: packages/web/src/GlanceSection.tsx
markers: glance-section

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix a TypeScript error in `packages/web/src/GlanceSection.tsx`.
The error is due to `split().map(Number)` resulting in `number | undefined` because of `noUncheckedIndexedAccess`.
The fix instructions say:
1. Replace the two split lines and the two `new Date(Date.UTC(...))` lines with `Date.parse(firstDate)` and `Date.parse(lastDate)`, and compute dayCount from those numbers.
Change nothing else.

Let's look at the current code:
```tsx
  const [fy, fm, fd] = firstDate.split("-").map(Number);
  const [ly, lm, ld] = lastDate.split("-").map(Number);
  const firstDay = new Date(Date.UTC(fy, fm - 1, fd));
  const lastDay = new Date(Date.UTC(ly, lm - 1, ld));
  const dayCount =
    Math.round((lastDay.getTime() - firstDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;
```

Replace with:
```tsx
  const firstDay = Date.parse(firstDate);
  const lastDay = Date.parse(lastDate);
  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;
```

Wait, `Date.parse` returns a number (milliseconds). The difference in milliseconds divided by `(1000 * 60 * 60 * 24)` gives the number of days. Since both are UTC midnight, the difference will be an exact multiple of 24 hours (assuming no DST issues, which UTC avoids). `Math.round` is safe.

Let's verify the exact lines to replace:
```tsx
  // Calculate number of days covered (both inclusive, UTC)
  const [fy, fm, fd] = firstDate.split("-").map(Number);
  const [ly, lm, ld] = lastDate.split("-").map(Number);
  const firstDay = new Date(Date.UTC(fy, fm - 1, fd));
  const lastDay = new Date(Date.UTC(ly, lm - 1, ld));
  const dayCount =
    Math.round((lastDay.getTime() - firstDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;
```

Replace with:
```tsx
  // Calculate number of days covered (both inclusive, UTC)
  const firstDay = Date.parse(firstDate);
  const lastDay = Date.parse(lastDate);
  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;
```

Wait, the prompt says: "Replace the two split lines and the two `new Date(Date.UTC(...))` lines with `Date.parse(firstDate)` and `Date.parse(lastDate)` (a "YYYY-MM-DD" string parses as UTC midnight), and compute dayCount from those numbers."

So the new block should be:
```tsx
  // Calculate number of days covered (both inclusive, UTC)
  const firstDay = Date.parse(firstDate);
  const lastDay = Date.parse(lastDate);
  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;
```

Let's check the exact function to output. I will write the complete function as requested.

Current function:
```tsx
export function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {
  const { firstDate, lastDate, month, newestDate, budget } = week;

  // Calculate number of days covered (both inclusive, UTC)
  const firstDay = Date.parse(firstDate);
  const lastDay = Date.parse(lastDate);
  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;

  // Paragraph 1: week date range
  let weekText: string;
  if (firstDate === lastDate) {
    weekText = `This week: ${formatDay(firstDate)}.`;
  } else {
    weekText = `This week: ${formatDay(firstDate)} to ${formatDay(lastDate)}.`;
  }
  if (dayCount < 7) {
    weekText += ` Only the days in ${formatMonth(month)} count.`;
  }

  // Paragraph 4: newest bank data
  let noteText: string;
  if (newestDate === null) {
    noteText = "No transactions yet.";
  } else {
    noteText = `Newest bank data: ${formatDay(newestDate)}.`;
    if (newestDate < firstDate) {
      noteText += " Nothing from this week has arrived yet, so the amount spent may be too low.";
    }
  }

  return (
    <section aria-labelledby="glance-heading">
      <h2 id="glance-heading">At a glance</h2>
      <p>{weekText}</p>
      <GlanceTable week={week} />
      {budget === null && newestDate !== null && (
        <p>
          There is no weekly budget, because it needs income that repeats, such as a paycheck.
        </p>
      )}
      <p className="note">{noteText}</p>
    </section>
  );
}
```

Check constraints: "Change nothing else."
The doc comment stays.
The signature stays.
The rest stays.

Let's double check the `dayCount` calculation.
`Date.parse("2026-12-28")` -> UTC midnight.
`Date.parse("2026-12-31")` -> UTC midnight.
Difference is 3 days in ms.
`3 * 24 * 60 * 60 * 1000 / (24 * 60 * 60 * 1000) = 3`.
`Math.round(3) + 1 = 4`. Correct.

One minor point: `Date.parse` returns `number`. It's safe.
The code matches the instruction exactly.

I will now call `write_function`.

### Tool write_function

```
{"code":"// FACTORY:BEGIN glance-section\n/**\n * <section aria-labelledby=\"glance-heading\"> with <h2 id=\"glance-heading\">At a glance</h2>, then\n * in this order (each sentence is ONE string, so one text node; dates with formatDay):\n * 1. <p>: \"This week: Dec 28, 2026 to Dec 31, 2026.\" or, when firstDate === lastDate, \"This week:\n *    Mar 1, 2026.\". When fewer than 7 days are covered (firstDate to lastDate, both included) the\n *    same string continues with \" Only the days in December 2026 count.\" (formatMonth(month)).\n *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.\n * 2. <GlanceTable week={week} />\n * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,\n *    because it needs income that repeats, such as a paycheck.</p>\n * 4. <p className=\"note\">: \"Newest bank data: Dec 30, 2026.\"; when newestDate < firstDate the\n *    same string continues with \" Nothing from this week has arrived yet, so the amount spent may\n *    be too low.\". When newestDate is null the whole text is \"No transactions yet.\".\n * No inline styles. Throws nothing.\n */\nexport function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {\n  const { firstDate, lastDate, month, newestDate, budget } = week;\n\n  // Calculate number of days covered (both inclusive, UTC)\n  const firstDay = Date.parse(firstDate);\n  const lastDay = Date.parse(lastDate);\n  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;\n\n  // Paragraph 1: week date range\n  let weekText: string;\n  if (firstDate === lastDate) {\n    weekText = `This week: ${formatDay(firstDate)}.`;\n  } else {\n    weekText = `This week: ${formatDay(firstDate)} to ${formatDay(lastDate)}.`;\n  }\n  if (dayCount < 7) {\n    weekText += ` Only the days in ${formatMonth(month)} count.`;\n  }\n\n  // Paragraph 4: newest bank data\n  let noteText: string;\n  if (newestDate === null) {\n    noteText = \"No transactions yet.\";\n  } else {\n    noteText = `Newest bank data: ${formatDay(newestDate)}.`;\n    if (newestDate < firstDate) {\n      noteText += \" Nothing from this week has arrived yet, so the amount spent may be too low.\";\n    }\n  }\n\n  return (\n    <section aria-labelledby=\"glance-heading\">\n      <h2 id=\"glance-heading\">At a glance</h2>\n      <p>{weekText}</p>\n      <GlanceTable week={week} />\n      {budget === null && newestDate !== null && (\n        <p>\n          There is no weekly budget, because it needs income that repeats, such as a paycheck.\n        </p>\n      )}\n      <p className=\"note\">{noteText}</p>\n    </section>\n  );\n}\n// FACTORY:END glance-section","marker":"glance-section"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

The tool returned an error because I included the `// FACTORY:BEGIN glance-section` and `// FACTORY:END glance-section` lines in the code I passed to `write_function`. The instructions say "leave the FACTORY marker lines out of your code". I will remove them and call the tool again.

### Tool write_function

```
{"code":"/**\n * <section aria-labelledby=\"glance-heading\"> with <h2 id=\"glance-heading\">At a glance</h2>, then\n * in this order (each sentence is ONE string, so one text node; dates with formatDay):\n * 1. <p>: \"This week: Dec 28, 2026 to Dec 31, 2026.\" or, when firstDate === lastDate, \"This week:\n *    Mar 1, 2026.\". When fewer than 7 days are covered (firstDate to lastDate, both included) the\n *    same string continues with \" Only the days in December 2026 count.\" (formatMonth(month)).\n *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.\n * 2. <GlanceTable week={week} />\n * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,\n *    because it needs income that repeats, such as a paycheck.</p>\n * 4. <p className=\"note\">: \"Newest bank data: Dec 30, 2026.\"; when newestDate < firstDate the\n *    same string continues with \" Nothing from this week has arrived yet, so the amount spent may\n *    be too low.\". When newestDate is null the whole text is \"No transactions yet.\".\n * No inline styles. Throws nothing.\n */\nexport function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {\n  const { firstDate, lastDate, month, newestDate, budget } = week;\n\n  // Calculate number of days covered (both inclusive, UTC)\n  const firstDay = Date.parse(firstDate);\n  const lastDay = Date.parse(lastDate);\n  const dayCount = Math.round((lastDay - firstDay) / (1000 * 60 * 60 * 24)) + 1;\n\n  // Paragraph 1: week date range\n  let weekText: string;\n  if (firstDate === lastDate) {\n    weekText = `This week: ${formatDay(firstDate)}.`;\n  } else {\n    weekText = `This week: ${formatDay(firstDate)} to ${formatDay(lastDate)}.`;\n  }\n  if (dayCount < 7) {\n    weekText += ` Only the days in ${formatMonth(month)} count.`;\n  }\n\n  // Paragraph 4: newest bank data\n  let noteText: string;\n  if (newestDate === null) {\n    noteText = \"No transactions yet.\";\n  } else {\n    noteText = `Newest bank data: ${formatDay(newestDate)}.`;\n    if (newestDate < firstDate) {\n      noteText += \" Nothing from this week has arrived yet, so the amount spent may be too low.\";\n    }\n  }\n\n  return (\n    <section aria-labelledby=\"glance-heading\">\n      <h2 id=\"glance-heading\">At a glance</h2>\n      <p>{weekText}</p>\n      <GlanceTable week={week} />\n      {budget === null && newestDate !== null && (\n        <p>\n          There is no weekly budget, because it needs income that repeats, such as a paycheck.\n        </p>\n      )}\n      <p className=\"note\">{noteText}</p>\n    </section>\n  );\n}","marker":"glance-section"}
```

→

```
OK: wrote 59 lines between the glance-section markers; all functions written
```

## Stopped: every marker written
