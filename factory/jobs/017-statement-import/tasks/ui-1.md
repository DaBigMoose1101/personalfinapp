target: packages/web/src/ImportSection.tsx
markers: account-fields, csv-controls, preview-table, past-imports

## Functions

```ts
/**
 * A fragment of labelled controls (label text wraps the control, so it is the accessible name):
 * - "Account" <select value={selected}>: one option per imported account, value its id, text
 *   "<name> (<institution>)", then value "new", text "New account";
 * - only when selected is "new": "Name" and "Bank" text inputs (maxLength 60) and a "Type" select
 *   with the TYPE_LABELS options;
 * - a text input (inputMode "decimal") labelled "Amount owed now" if the type (of the selected
 *   account, or draft.type when new) is "credit" or "loan", else "Balance now".
 * Each control calls onChange with draft and its one field replaced (the account select sets
 * `choice`).
 */
function AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {
  throw new Error("not implemented");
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
 * Each change calls onChange with a new mapping; `mapping` is not changed.
 */
function CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {
  throw new Error("not implemented");
}

/**
 * <div className="table-scroll" tabIndex={0}> with a <table aria-label="Statement preview">: header cells
 * Import, Date, Description, Amount, Direction, then the first `shown` rows. For row i (number
 * n = i + 1):
 * - <input type="checkbox" aria-label="Import row <n>" checked={row.ticked}>, onTick(i, checked);
 * - formatDay(row.date);
 * - row.description as React text, followed, when row.duplicate, by
 *   <span className="import-duplicate">Already imported?</span>;
 * - formatCents(Math.abs(row.amountCents)) in a cell with className "amount";
 * - <select aria-label="Direction of row <n>"> with "in" "money in" and "out" "money out", showing
 *   the sign of amountCents; a change calls onFlip(i), which reverses it.
 * When rows.length > shown, after the table: <button type="button">Show more</button> calling
 * onMore.
 */
function PreviewTable({ rows, shown, onTick, onFlip, onMore }: { rows: PreviewRow[]; shown: number; onTick: (index: number, ticked: boolean) => void; onFlip: (index: number) => void; onMore: () => void }): ReactElement {
  throw new Error("not implemented");
}

/**
 * null when there are no imports. Else a fragment: <h3>Past imports</h3>,
 * <p className="note">Removing an import also removes the labels of its transactions.</p> and a
 * <ul> with one <li> per import: the text "<account name> (<institution>), <formatDay from> to
 * <formatDay to>, <count> transactions" ("1 transaction" for one; "Unknown account" if the
 * account is not in `accounts`) and <button type="button" aria-label="Remove import into <account
 * name>, <formatDay from> to <formatDay to>" aria-disabled={saving ? "true" : undefined}>Remove
 * </button>, which calls onRemove(importId).
 */
function PastImports({ imports, accounts, saving, onRemove }: { imports: ImportSummary[]; accounts: Account[]; saving: boolean; onRemove: (importId: string) => void }): ReactElement | null {
  throw new Error("not implemented");
}
```

## Context

Constants at the top of the target. AccountDraft and PreviewRow: packages/web/src/import-form.ts. CsvMapping, CsvRecord, ImportSummary: packages/shared/src/statement.ts. formatDay (packages/web/src/format.ts), formatCents, columnNames are imported.

## Tests

packages/web/src/import.test.tsx: describe blocks from 'the empty dashboard' on.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. No zod, no inline styles, no dangerouslySetInnerHTML. JSX; bank text only as React children. Follow the doc comments' labels and texts exactly: the tests find controls by them. Where a doc says `<label>Name <input></label>`, the label wraps the control.
