target: packages/web/src/CostCutsSection.tsx
markers: cost-cuts-section

## Functions
Current code, with errors to fix:
```ts
// FACTORY:BEGIN cost-cuts-section
/**
 * <section aria-labelledby="cost-cuts-heading"> with
 * <h2 id="cost-cuts-heading">Ways to cut costs</h2> and then, in this order:
 * 1. with cuts (cuts.length > 0): <p className="total">You could save about $76.67 a month.</p>
 *    (formatCents(totalCents)); without: <p>No savings found in your labeled spending.</p>
 * 2. <p className="note">: if months is not empty, `Based on 3 full months, January 2026 to March 2026.`
 *    (months.length, then formatMonth of the first and of the last month); if it is empty,
 *    `Comparing categories and fees needs two full calendar months of transactions.`
 * 3. with cuts: <CutsTable cuts={cuts} />
 * 4. if unlabeledCents > 0: <p>About $20.00 a month of spending has no label, so it isn't looked at.
 *    Label it to improve this list.</p> (formatCents(unlabeledCents); one sentence pair, one space
 *    between them)
 * 5. with cuts: <h3>What these estimates assume</h3> and a <ul> with one <li> per assumption (key:
 *    the text), always visible (never hidden or in <details>).
 * Each sentence of text is one string. Throws nothing.
 */
export function CostCutsSection({ costCuts }: { costCuts: CostCuts }): ReactElement {
  const { cuts, totalCents, unlabeledCents, months, assumptions } = costCuts;
  const hasCuts = cuts.length > 0;

  return (
    <section aria-labelledby="cost-cuts-heading">
      <h2 id="cost-cuts-heading">Ways to cut costs</h2>
      {hasCuts
        ? <p className="total">{`You could save about ${formatCents(totalCents)} a month.`}</p>
        : <p className="total">No savings found in your labeled spending.</p>}
      {months.length > 0
        ? <p className="note">{`Based on ${months.length} full months, ${formatMonth(months[0])} to ${formatMonth(months[months.length - 1])}.`}</p>
        : <p className="note">Comparing categories and fees needs two full calendar months of transactions.</p>}
      {hasCuts && <CutsTable cuts={cuts} />}
      {unlabeledCents > 0 && (
        <p>{`About ${formatCents(unlabeledCents)} a month of spending has no label, so it isn't looked at. Label it to improve this list.`}</p>
      )}
      {hasCuts && (
        <>
          <h3>What these estimates assume</h3>
          <ul>
            {assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
// FACTORY:END cost-cuts-section

```

## Output
```
CostCutsSection.tsx(92,86) and (92,115): error TS2345: Argument of type 'string | undefined' is not assignable to parameter of type 'string'.
AssertionError: expected 'total' to be ''   (the "No savings found" paragraph)
```

## Fixes
1. Use `months[0]!` and `months[months.length - 1]!`.
2. The "No savings found in your labeled spending." paragraph is a plain `<p>` with no className.

## Tests
packages/web/src/cost-cuts.test.tsx

## Constraints
Only existing imports and no new top-level functions. Keep behaviour that already passes; change only what is listed. TypeScript has noUncheckedIndexedAccess: an indexed array element or destructured element is `T | undefined`.
