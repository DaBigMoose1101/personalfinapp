target: packages/web/src/ImportSection.tsx
markers: csv-controls

## Current code

```ts
/**
 * <div className="import-form"> with labelled selects, values being column indexes and option texts
 * from columnNames(records, mapping.headerRow):
 * - "Date column" (first option value -1, "Choose...");
 * - "Description column" (first option value -1, "None");
 * - "Amounts are in": value "single" "One column", or "split" "Separate out and in columns".
 *   Changing it sets amount to { kind: "single", column: -1, positiveIs: "in" } or { kind:
 *   "split", out: -1, in: -1 };
 * - single: "Amount column" (first option -1 "Choose...") and "Positive amounts are" with options
 *   "in" "money in" and "out" "money out";
 * - split: "Money out column" and "Money in column" (first option -1 "Choose...").
 * Each change calls onChange with a new mapping; `mapping` is not changed.
 */
function CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {
  const names = columnNames(records, mapping.headerRow);

  const colOptions = (firstText: string, firstValue: number) => (
    <>
      <option value={firstValue}>{firstText}</option>
      {names.map((name, i) => (
        <option key={i} value={i}>
          {name}
        </option>
      ))}
    </>
  );

  const setAmount = (amount: CsvMapping["amount"]) => onChange({ ...mapping, amount });
  const setDate = (date: number) => onChange({ ...mapping, date });
  const setDescription = (description: number) => onChange({ ...mapping, description });

  if (mapping.amount.kind === "single") {
    return (
      <>
        <label>
          Date column
          <select value={mapping.date} onChange={(e) => setDate(Number(e.target.value))}>
            {colOptions("Choose...", -1)}
          </select>
        </label>
        <label>
          Description column
          <select value={mapping.description} onChange={(e) => setDescription(Number(e.target.value))}>
            {colOptions("None", -1)}
          </select>
        </label>
        <label>
          Amounts are in
          <select value={mapping.amount.kind} onChange={(e) => setAmount({ kind: "single", column: -1, positiveIs: "in" })}>
            <option value="single">One column</option>
            <option value="split">Separate out and in columns</option>
          </select>
        </label>
        <label>
          Amount column
          <select value={mapping.amount.column} onChange={(e) => setAmount({ ...mapping.amount, column: Number(e.target.value) })}>
            {colOptions("Choose...", -1)}
          </select>
        </label>
        <label>
          Positive amounts are
          <select value={mapping.amount.positiveIs} onChange={(e) => setAmount({ ...mapping.amount, positiveIs: e.target.value as "in" | "out" })}>
            <option value="in">money in</option>
            <option value="out">money out</option>
          </select>
        </label>
      </>
    );
  }

  return (
    <>
      <label>
        Date column
        <select value={mapping.date} onChange={(e) => setDate(Number(e.target.value))}>
          {colOptions("Choose...", -1)}
        </select>
      </label>
      <label>
        Description column
        <select value={mapping.description} onChange={(e) => setDescription(Number(e.target.value))}>
          {colOptions("None", -1)}
        </select>
      </label>
      <label>
        Amounts are in
        <select value={mapping.amount.kind} onChange={(e) => setAmount({ kind: "split", out: -1, in: -1 })}>
          <option value="single">One column</option>
          <option value="split">Separate out and in columns</option>
        </select>
      </label>
      <label>
        Money out column
        <select value={mapping.amount.out} onChange={(e) => setAmount({ ...mapping.amount, out: Number(e.target.value) })}>
          {colOptions("Choose...", -1)}
        </select>
      </label>
      <label>
        Money in column
        <select value={mapping.amount.in} onChange={(e) => setAmount({ ...mapping.amount, in: Number(e.target.value) })}>
          {colOptions("Choose...", -1)}
        </select>
      </label>
    </>
  );
}
```

## Diagnosis and fixes

1. "Amounts are in" ignores the chosen value: its onChange must be `e.target.value === "split" ? { kind: "split", out: -1, in: -1 } : { kind: "single", column: -1, positiveIs: "in" }`, in one select used by both kinds.
2. tsc: `{ ...mapping.amount, column: ... }` loses the union's narrowing inside callbacks. Assign `const amount = mapping.amount;` first and render `{amount.kind === "single" ? (<>...</>) : (<>...</>)}` with each branch capturing narrowed consts (for example `const single = amount.kind === "single" ? amount : null`).
3. Wrap everything in <div className="import-form"> as the doc says, and render the Date, Description and "Amounts are in" controls only once. Write `<label>Date column <select>...` (label wraps control).

## Context

columnNames(records, headerRow): string[]. CsvMapping = { headerRow, date, description, amount: { kind: "single"; column; positiveIs } | { kind: "split"; out; in } }.

## Tests

packages/web/src/import.test.tsx: 'reading choices'.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
