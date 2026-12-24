target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary

## Functions
```ts
// FACTORY:BEGIN limit-summary
/**
 * The headline, as a fragment, in this order:
 * - only if shortfallCents is 0: <p className="total">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>
 * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
 *   when daysLeft < 7 the sentence is instead
 *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:
 *   perWeekCents); daysLeft of exactly 7 says "a week";
 * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>
 * - <p className="note">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>
 * Each sentence is one string. Throws nothing.
 */
function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
  const { month, daysLeft, perDayCents, perWeekCents, shortfallCents, leftCents } = limit;

  const paragraphs: ReactElement[] = [];

  if (shortfallCents === 0) {
    paragraphs.push(
      <p className="total">
        {`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}
      </p>
    );
  }

  const weekText = daysLeft < 7 ? "until the end of the month" : "a week";
  paragraphs.push(
    <p className="total">
      {`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}
    </p>
  );

  if (shortfallCents > 0) {
    paragraphs.push(
      <p className="total">
        {`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}
      </p>
    );
  }

  paragraphs.push(
    <p className="note">
      {`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}
    </p>
  );

  return <>{paragraphs}</>;
}
// FACTORY:END limit-summary
```

## Errors
Test "renders without React warnings": console.error was called with `Each child in a list should have a unique "key" prop. Check the render method of SpendingLimitSection. It was passed a child from LimitSummary.`

## Diagnosis and fixes
1. Do not collect the <p> elements in an array. Return a fragment <>...</> with them written directly as JSX children, in this order:
2. {shortfallCents === 0 && <p className="total">...left to spend...</p>}
3. the daily/weekly <p className="total">
4. {shortfallCents > 0 && <p className="total">...short by...</p>}
5. <p className="note">. Keep every sentence and class exactly as now, each sentence one string.

## Context
- days(n), formatCents, formatDay, formatMonth are already in the file or imported.

## Tests
packages/web/src/spending-limit.test.tsx

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures.
