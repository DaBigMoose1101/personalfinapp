target: packages/web/src/ImportSection.tsx
markers: account-fields, csv-controls, preview-table

## Current code

```ts
/**
 * A fragment of labelled controls (label text wraps the control, so it is the accessible name):
 * - "Account" <select value={selected}>: one option per imported account, value its id, text
 *   "<name> (<institution>)", then value "new", text "New account";
 * - only when selected is "new": "Name" and "Bank" text inputs (maxLength 60) and a "Type" select
 *   with the TYPE_LABELS options;
 * - a text input (inputMode "decimal") labelled "Amount owed now" if the type (of the selected
 *   account, or draft.type when new) is "credit" or "loan", else "Balance now".
 * Every label has a space, {" "}, between its text and its control.
 * Each control calls onChange with draft and its one field replaced (the account select sets
 * `choice`).
 */
function AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {
  const acctType = selected === "new" ? draft.type : imported.find((a) => a.id === selected)?.type ?? "checking";
  const isCreditOrLoan = acctType === "credit" || acctType === "loan";

  const setChoice = (choice: string) => onChange({ ...draft, choice });
  const setName = (name: string) => onChange({ ...draft, name });
  const setBank = (bank: string) => onChange({ ...draft, bank });
  const setType = (type: Account["type"]) => onChange({ ...draft, type, balance: "" });
  const setBalance = (balance: string) => onChange({ ...draft, balance });

  return (
    <>
      <label>
        Account
        <select value={selected} onChange={(e) => setChoice(e.target.value)}>
          {imported.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} ({a.institution})
            </option>
          ))}
          <option value="new">New account</option>
        </select>
      </label>
      {selected === "new" && (
        <>
          <label>
            Name
            <input type="text" maxLength={60} value={draft.name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            Bank
            <input type="text" maxLength={60} value={draft.bank} onChange={(e) => setBank(e.target.value)} />
          </label>
          <label>
            Type
            <select value={draft.type} onChange={(e) => setType(e.target.value as Account["type"])}>
              {Object.entries(TYPE_LABELS).map(([type, label]) => (
                <option key={type} value={type}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </>
      )}
      <label>
        {isCreditOrLoan ? "Amount owed now" : "Balance now"}
        <input type="text" inputMode="decimal" value={draft.balance} onChange={(e) => setBalance(e.target.value)} />
      </label>
    </>
  );
}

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
 * Every label has a space, {" "}, between its text and its control.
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

  const amount = mapping.amount;

  return (
    <div className="import-form">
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
        <select value={amount.kind} onChange={(e) => setAmount(e.target.value === "split" ? { kind: "split", out: -1, in: -1 } : { kind: "single", column: -1, positiveIs: "in" })}>
          <option value="single">One column</option>
          <option value="split">Separate out and in columns</option>
        </select>
      </label>
      {amount.kind === "single" ? (
        <>
          <label>
            Amount column
            <select value={amount.column} onChange={(e) => setAmount({ ...amount, column: Number(e.target.value) })}>
              {colOptions("Choose...", -1)}
            </select>
          </label>
          <label>
            Positive amounts are
            <select value={amount.positiveIs} onChange={(e) => setAmount({ ...amount, positiveIs: e.target.value as "in" | "out" })}>
              <option value="in">money in</option>
              <option value="out">money out</option>
            </select>
          </label>
        </>
      ) : (
        <>
          <label>
            Money out column
            <select value={amount.out} onChange={(e) => setAmount({ ...amount, out: Number(e.target.value) })}>
              {colOptions("Choose...", -1)}
            </select>
          </label>
          <label>
            Money in column
            <select value={amount.in} onChange={(e) => setAmount({ ...amount, in: Number(e.target.value) })}>
              {colOptions("Choose...", -1)}
            </select>
          </label>
        </>
      )}
    </div>
  );
}

/**
 * <div className="table-scroll" tabIndex={0}> with a <table aria-label="Statement preview">: header cells
 * Import, Date, Description, Amount (with className "amount"), Direction, then the first `shown` rows. For row i (number
 * n = i + 1):
 * - <input type="checkbox" aria-label="Import row <n>" checked={row.ticked}>, onTick(i, checked);
 * - formatDay(row.date) in a cell with className "date";
 * - in a cell with className "name-cell", row.description as React text, followed, when row.duplicate, by
 *   <span className="import-duplicate">Already imported?</span>;
 * - formatCents(Math.abs(row.amountCents)) in a cell with className "amount";
 * - <select aria-label="Direction of row <n>"> with "in" "money in" and "out" "money out", showing
 *   the sign of amountCents; a change calls onFlip(i), which reverses it.
 * When rows.length > shown, after that div (not inside it; return a fragment):
 * <button type="button">Show more</button> calling onMore.
 */
function PreviewTable({ rows, shown, onTick, onFlip, onMore }: { rows: PreviewRow[]; shown: number; onTick: (index: number, ticked: boolean) => void; onFlip: (index: number) => void; onMore: () => void }): ReactElement {
  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label="Statement preview">
        <thead>
          <tr>
            <th>Import</th>
            <th>Date</th>
            <th>Description</th>
            <th>Amount</th>
            <th>Direction</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, shown).map((row, i) => {
            const n = i + 1;
            const direction = row.amountCents >= 0 ? "in" : "out";
            return (
              <tr key={i}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={`Import row ${n}`}
                    checked={row.ticked}
                    onChange={(e) => onTick(i, e.target.checked)}
                  />
                </td>
                <td>{formatDay(row.date)}</td>
                <td>
                  {row.description}
                  {row.duplicate && <span className="import-duplicate">Already imported?</span>}
                </td>
                <td className="amount">{formatCents(Math.abs(row.amountCents))}</td>
                <td>
                  <select
                    aria-label={`Direction of row ${n}`}
                    value={direction}
                    onChange={(e) => {
                      if (e.target.value !== direction) {
                        onFlip(i);
                      }
                    }}
                  >
                    <option value="in">money in</option>
                    <option value="out">money out</option>
                  </select>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length > shown && <button type="button" onClick={onMore}>Show more</button>}
    </div>
  );
}
```

## Diagnosis and fixes

1. account-fields and csv-controls: label text touches its control because JSX drops the newline. In EVERY label write the text, then {" "}, then the control, e.g. `<label>Name{" "}<input .../></label>`.
2. preview-table: the Amount header is `<th className="amount">`; the date cell `className="date"`; the description cell `className="name-cell"`.
3. preview-table: "Show more" must be after the `div.table-scroll`, not inside it: return a fragment `<><div ...>...</div>{rows.length > shown && <button ...>Show more</button>}</>`.

## Context

No other change.

## Tests

packages/web/src/import.test.tsx: 'review round 1'.

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
