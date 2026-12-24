# patch web.patch-1

target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `limit-summary` function in `packages/web/src/SpendingLimitSection.tsx`.
The diagnosis says that in the JSX text for the shortfall paragraph, `${formatCents(x)}` is being used inside a JSX text node, which results in `$$120.00` because `formatCents` already includes the `$`.
The fix is to build the shortfall sentence as one template string inside braces: `{`You are short by ${formatCents(shortfallCents)} for this pay period.`}`.
Also, the note sentence should be built the same way.

Let's look at the current code:
```tsx
      {shortfallCents > 0 && (
        <p className="total">You are short by ${formatCents(shortfallCents)} for this pay period.</p>
      )}
```
This should be:
```tsx
      {shortfallCents > 0 && (
        <p className="total">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>
      )}
```

And the note:
```tsx
      <p className="note">
        As of {formatDay(asOf)}. Next payday: {formatDay(nextPayday)}, in {days(daysLeft)}, from {payer}.
      </p>
```
Should be:
```tsx
      <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
```

Wait, looking at the doc comment:
```
 * - <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
```
The doc comment already shows the correct format, but the implementation has it split across lines.

Let's construct the corrected function.

```tsx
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
        <p className="total">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>
      )}
      <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
    </>
  );
}
```

Wait, let's double check the exact wording of the fix instructions:
1. Build the shortfall sentence as one template string inside braces: {`You are short by ${formatCents(shortfallCents)} for this pay period.`}
2. Build the note sentence the same way, as one template string.

The current code for the note is:
```tsx
      <p className="note">
        As of {formatDay(asOf)}. Next payday: {formatDay(nextPayday)}, in {days(daysLeft)}, from {payer}.
      </p>
```
I will change it to:
```tsx
      <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
```

Everything matches. I will write the function.
One minor point: the doc comment has a typo in the instructions: `daysLeft < 7 the sentence is instead` but that's just context. I'll keep the function body exactly as requested.

Let's prepare the `write_function` call.
```tsx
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
        <p className="total">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>
      )}
      <p className="note">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>
    </>
  );
}
```

Check constraints: "Keep each signature byte-for-byte: same name, parameters, defaults, types and return type. Keep the doc comment as it is."
I will keep the doc comment exactly as provided.
The implementation matches the fixes.
Ready.
I will call `write_function`.

### Tool write_function

```
{"marker":"limit-summary","code":"/**\n * The headline, as a fragment, in this order:\n * - <p className=\"total\">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;\n *   when daysLeft < 7 the sentence is instead\n *   `You can spend $80.00 a day, or $240.00 until your next payday.` (second amount: perWeekCents);\n *   daysLeft of exactly 7 says \"a week\";\n * - only if shortfallCents > 0: <p className=\"total\">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>;\n * - <p className=\"note\">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>\n * Each sentence is one string. payer is bank text: only ever React text.\n */\nfunction LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {\n  const { perDayCents, perWeekCents, shortfallCents, nextPayday, daysLeft, payer } = limit;\n\n  return (\n    <>\n      <p className=\"total\">\n        {daysLeft < 7\n          ? `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} until your next payday.`\n          : `You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}\n      </p>\n      {shortfallCents > 0 && (\n        <p className=\"total\">{`You are short by ${formatCents(shortfallCents)} for this pay period.`}</p>\n      )}\n      <p className=\"note\">{`As of ${formatDay(asOf)}. Next payday: ${formatDay(nextPayday)}, in ${days(daysLeft)}, from ${payer}.`}</p>\n    </>\n  );\n}"}
```

→

```
OK: wrote 27 lines between the limit-summary markers; all functions written
```

## Stopped: every marker written
