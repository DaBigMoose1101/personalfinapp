# patch SpendingLimitSection.round-1

target: packages/web/src/SpendingLimitSection.tsx
markers: limit-summary

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix the `LimitSummary` function in `packages/web/src/SpendingLimitSection.tsx`.
The issue is that it's returning a fragment with an array of React elements, which causes a React warning about missing keys.
The fix instructions say:
1. Do not collect the `<p>` elements in an array. Return a fragment `<>...</>` with them written directly as JSX children.
2. `{shortfallCents === 0 && <p className="total">...left to spend...</p>}`
3. the daily/weekly `<p className="total">`
4. `{shortfallCents > 0 && <p className="total">...short by...</p>}`
5. `<p className="note">`
Keep every sentence and class exactly as now.

Let's rewrite the function according to these instructions.

Current code:
```tsx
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
```

Fixed code:
```tsx
function LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {
  const { month, daysLeft, perDayCents, perWeekCents, shortfallCents, leftCents } = limit;

  const weekText = daysLeft < 7 ? "until the end of the month" : "a week";

  return (
    <>
      {shortfallCents === 0 && (
        <p className="total">
          {`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}
        </p>
      )}
      <p className="total">
        {`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}
      </p>
      {shortfallCents > 0 && (
        <p className="total">
          {`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}
        </p>
      )}
      <p className="note">
        {`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}
      </p>
    </>
  );
}
```

Wait, the instructions say:
2. `{shortfallCents === 0 && <p className="total">...left to spend...</p>}`
3. the daily/weekly `<p className="total">`
4. `{shortfallCents > 0 && <p className="total">...short by...</p>}`
5. `<p className="note">`

I'll follow that exactly.

Let's double check the exact strings from the doc comment:
- only if shortfallCents is 0: `<p className="total">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>`
- `<p className="total">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}</p>`;
- only if shortfallCents > 0: `<p className="total">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>`
- `<p className="note">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>`

Everything matches.

I will write the function now.
One minor thing: The prompt says "Do not collect the <p> elements in an array. Return a fragment <>...</> with them written directly as JSX children".

I'll produce the exact code.
No extra imports or changes.
Ready.
I'll call `write_function`.

### Tool write_function

```
{"marker":"limit-summary","code":"/**\n * The headline, as a fragment, in this order:\n * - only if shortfallCents is 0: <p className=\"total\">{`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}</p>\n * - <p className=\"total\">{`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} a week.`}</p>;\n *   when daysLeft < 7 the sentence is instead\n *   `You can spend $80.00 a day, or $240.00 until the end of the month.` (second amount:\n *   perWeekCents); daysLeft of exactly 7 says \"a week\";\n * - only if shortfallCents > 0: <p className=\"total\">{`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}</p>\n * - <p className=\"note\">{`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}</p>\n * Each sentence is one string. Throws nothing.\n */\nfunction LimitSummary({ asOf, limit }: { asOf: string; limit: SpendingLimit }): ReactElement {\n  const { month, daysLeft, perDayCents, perWeekCents, shortfallCents, leftCents } = limit;\n\n  const weekText = daysLeft < 7 ? \"until the end of the month\" : \"a week\";\n\n  return (\n    <>\n      {shortfallCents === 0 && (\n        <p className=\"total\">\n          {`You have ${formatCents(leftCents)} left to spend in ${formatMonth(month)}.`}\n        </p>\n      )}\n      <p className=\"total\">\n        {`You can spend ${formatCents(perDayCents)} a day, or ${formatCents(perWeekCents)} ${weekText}.`}\n      </p>\n      {shortfallCents > 0 && (\n        <p className=\"total\">\n          {`You are short by ${formatCents(shortfallCents)} for ${formatMonth(month)}.`}\n        </p>\n      )}\n      <p className=\"note\">\n        {`As of ${formatDay(asOf)}, with ${days(daysLeft)} left in the month, counting that day.`}\n      </p>\n    </>\n  );\n}"}
```

→

```
OK: wrote 37 lines between the limit-summary markers; all functions written
```

## Stopped: every marker written
