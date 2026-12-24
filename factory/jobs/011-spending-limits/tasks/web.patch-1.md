target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary

## Functions (current code)
```ts
// FACTORY:BEGIN limit-summary
/**
 * The headline, as a fragment, in this order:
 * - <p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;
 *   when daysLeft < 7 the sentence is instead
 *   `You can spend $80.00 a day, or $240.00 until your next payday.` (second amount: perWeekCents);
 *   daysLeft of exactly 7 says "a week";
 * - only if shortfallCents > 0: <p className="total">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>;
 * - <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
 * Each sentence is one string. payer is bank text: only ever React text.
 */
function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
  const { perDayCents, perWeekCents, shortfallCents, nextPayday, daysLeft, payer } = limit;

  return (
    <>
      <p className="total">
        {daysLeft < 7
          ? `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} until your next payday.`
          : `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}
      </p>
      {shortfallCents > 0 && (
        <p className="total">You are short by ${formatCents(shortfallCents)} for this pay period.</p>
      )}
      <p className="note">
        As of {formatDay(asOf)}. Next payday: {formatDay(nextPayday)}, in {days(daysLeft)}, from {payer}.
      </p>
    </>
  );
}
// FACTORY:END limit-summary
```

## Test output
packages/web/src/spending-limit.test.tsx "shows the shortfall and a negative amount left":
Unable to find an element with the text: You are short by $120.00 for this pay period.

## Diagnosis
In JSX text, `${formatCents(x)}` is a literal "$" followed by the value, so the page shows "$$120.00". formatCents already includes the "$".

## Fixes
1. Build the shortfall sentence as one template string inside braces: {`You are short by ${formatCents(shortfallCents)} for this pay period.`}
2. Build the note sentence the same way, as one template string.

## Context
formatCents(12000) is "$120.00". formatDay and days(n) are in this file or imported.

## Tests
packages/web/src/spending-limit.test.tsx

## Constraints
Only existing imports, no new functions, same signature.
