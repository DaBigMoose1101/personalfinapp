target: packages/web/src/GlanceSection.tsx
markers: glance-section

## Functions
Current code:
```tsx
// FACTORY:BEGIN glance-section
/**
 * <section aria-labelledby="glance-heading"> with <h2 id="glance-heading">At a glance</h2>, then
 * in this order (each sentence is ONE string, so one text node; dates with formatDay):
 * 1. <p>: "This week: Dec 28, 2026 to Dec 31, 2026." or, when firstDate === lastDate, "This week:
 *    Mar 1, 2026.". When fewer than 7 days are covered (firstDate to lastDate, both included) the
 *    same string continues with " Only the days in December 2026 count." (formatMonth(month)).
 *    Work the number of days out from the two dates (UTC), not from week.budget, which may be null.
 * 2. <GlanceTable week={week} />
 * 3. Only when week.budget is null AND newestDate is not null: <p>There is no weekly budget,
 *    because it needs income that repeats, such as a paycheck.</p>
 * 4. <p className="note">: "Newest bank data: Dec 30, 2026."; when newestDate < firstDate the
 *    same string continues with " Nothing from this week has arrived yet, so the amount spent may
 *    be too low.". When newestDate is null the whole text is "No transactions yet.".
 * No inline styles. Throws nothing.
 */
export function GlanceSection({ week }: { week: WeeklyBudget }): ReactElement {
  const { firstDate, lastDate, month, newestDate, budget } = week;

  // Calculate number of days covered (both inclusive, UTC)
  const [fy, fm, fd] = firstDate.split("-").map(Number);
  const [ly, lm, ld] = lastDate.split("-").map(Number);
  const firstDay = new Date(Date.UTC(fy, fm - 1, fd));
  const lastDay = new Date(Date.UTC(ly, lm - 1, ld));
  const dayCount =
    Math.round((lastDay.getTime() - firstDay.getTime()) / (1000 * 60 * 60 * 24)) + 1;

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
// FACTORY:END glance-section
```

## Errors
```
GlanceSection.tsx(97,38): error TS2769: No overload matches this call.
GlanceSection.tsx(97,42): error TS18048: 'fm' is possibly 'undefined'.
GlanceSection.tsx(98,37): error TS2769; (98,41): error TS18048: 'lm' is possibly 'undefined'.
```

## Diagnosis and fixes
The destructured numbers from split().map(Number) are typed number | undefined (noUncheckedIndexedAccess).
1. Replace the two split lines and the two `new Date(Date.UTC(...))` lines with `Date.parse(firstDate)` and
   `Date.parse(lastDate)` (a "YYYY-MM-DD" string parses as UTC midnight), and compute dayCount from those numbers.
Change nothing else.

## Context
The imports at the top of the target file.

## Tests
packages/web/src/glance.test.tsx

## Constraints
Only existing imports. No new functions.
