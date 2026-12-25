# patch ImportSection.round-1

target: packages/web/src/ImportSection.tsx
markers: account-fields, csv-controls, preview-table

## Turn 1 (tool_calls)

### Thinking

The user wants me to fix three functions in `packages/web/src/ImportSection.tsx`:
1. `account-fields` - needs space between label text and control in all labels
2. `csv-controls` - needs space between label text and control in all labels
3. `preview-table` - needs className on Amount header, date cell, description cell; and "Show more" button outside the div.table-scroll

Let me look at the current code and apply the fixes:

1. For `account-fields`:
   - Change `<label>Account\n<select...` to `<label>Account{" "}\n<select...`
   - Change `<label>Name\n<input...` to `<label>Name{" "}\n<input...`
   - Change `<label>Bank\n<input...` to `<label>Bank{" "}\n<input...`
   - Change `<label>Type\n<select...` to `<label>Type{" "}\n<select...`
   - Change `<label>{isCreditOrLoan ? "Amount owed now" : "Balance now"}\n<input...` to `<label>{isCreditOrLoan ? "Amount owed now" : "Balance now"}{" "}\n<input...`

2. For `csv-controls`:
   - Change `<label>Date column\n<select...` to `<label>Date column{" "}\n<select...`
   - Change `<label>Description column\n<select...` to `<label>Description column{" "}\n<select...`
   - Change `<label>Amounts are in\n<select...` to `<label>Amounts are in{" "}\n<select...`
   - Change `<label>Amount column\n<select...` to `<label>Amount column{" "}\n<select...`
   - Change `<label>Positive amounts are\n<select...` to `<label>Positive amounts are{" "}\n<select...`
   - Change `<label>Money out column\n<select...` to `<label>Money out column{" "}\n<select...`
   - Change `<label>Money in column\n<select...` to `<label>Money in column{" "}\n<select...`

3. For `preview-table`:
   - Change `<th>Amount</th>` to `<th className="amount">Amount</th>`
   - Change `<td>{formatDay(row.date)}</td>` to `<td className="date">{formatDay(row.date)}</td>`
   - Change `<td>{row.description}...` to `<td className="name-cell">{row.description}...`
   - Wrap the return in a fragment: `<><div className="table-scroll" tabIndex={0}>...</div>{rows.length > shown && <button type="button" onClick={onMore}>Show more</button>}</>`

Let me write the corrected functions.

### Tool write_function

```
{"marker":"account-fields","code":"/**\n * A fragment of labelled controls (label text wraps the control, so it is the accessible name):\n * - \"Account\" <select value={selected}>: one option per imported account, value its id, text\n *   \"<name> (<institution>)\", then value \"new\", text \"New account\";\n * - only when selected is \"new\": \"Name\" and \"Bank\" text inputs (maxLength 60) and a \"Type\" select\n *   with the TYPE_LABELS options;\n * - a text input (inputMode \"decimal\") labelled \"Amount owed now\" if the type (of the selected\n *   account, or draft.type when new) is \"credit\" or \"loan\", else \"Balance now\".\n * Every label has a space, {\" \"}, between its text and its control.\n * Each control calls onChange with draft and its one field replaced (the account select sets\n * `choice`).\n */\nfunction AccountFields({ imported, selected, draft, onChange }: { imported: Account[]; selected: string; draft: AccountDraft; onChange: (draft: AccountDraft) => void }): ReactElement {\n  const acctType = selected === \"new\" ? draft.type : imported.find((a) => a.id === selected)?.type ?? \"checking\";\n  const isCreditOrLoan = acctType === \"credit\" || acctType === \"loan\";\n\n  const setChoice = (choice: string) => onChange({ ...draft, choice });\n  const setName = (name: string) => onChange({ ...draft, name });\n  const setBank = (bank: string) => onChange({ ...draft, bank });\n  const setType = (type: Account[\"type\"]) => onChange({ ...draft, type, balance: \"\" });\n  const setBalance = (balance: string) => onChange({ ...draft, balance });\n\n  return (\n    <>\n      <label>\n        Account{\" \"}\n        <select value={selected} onChange={(e) => setChoice(e.target.value)}>\n          {imported.map((a) => (\n            <option key={a.id} value={a.id}>\n              {a.name} ({a.institution})\n            </option>\n          ))}\n          <option value=\"new\">New account</option>\n        </select>\n      </label>\n      {selected === \"new\" && (\n        <>\n          <label>\n            Name{\" \"}\n            <input type=\"text\" maxLength={60} value={draft.name} onChange={(e) => setName(e.target.value)} />\n          </label>\n          <label>\n            Bank{\" \"}\n            <input type=\"text\" maxLength={60} value={draft.bank} onChange={(e) => setBank(e.target.value)} />\n          </label>\n          <label>\n            Type{\" \"}\n            <select value={draft.type} onChange={(e) => setType(e.target.value as Account[\"type\"])}>\n              {Object.entries(TYPE_LABELS).map(([type, label]) => (\n                <option key={type} value={type}>\n                  {label}\n                </option>\n              ))}\n            </select>\n          </label>\n        </>\n      )}\n      <label>\n        {isCreditOrLoan ? \"Amount owed now\" : \"Balance now\"}{\" \"}\n        <input type=\"text\" inputMode=\"decimal\" value={draft.balance} onChange={(e) => setBalance(e.target.value)} />\n      </label>\n    </>\n  );\n}"}
```

→

```
OK: wrote 64 lines between the account-fields markers; still to write: csv-controls, preview-table
```

### Tool write_function

```
{"marker":"csv-controls","code":"/**\n * <div className=\"import-form\"> with labelled selects, values being column indexes and option texts\n * from columnNames(records, mapping.headerRow):\n * - \"Date column\" (first option value -1, \"Choose...\");\n * - \"Description column\" (first option value -1, \"None\");\n * - \"Amounts are in\": value \"single\" \"One column\", or \"split\" \"Separate out and in columns\".\n *   Changing it sets amount to { kind: \"single\", column: -1, positiveIs: \"in\" } or { kind:\n *   \"split\", out: -1, in: -1 };\n * - single: \"Amount column\" (first option -1 \"Choose...\") and \"Positive amounts are\" with options\n *   \"in\" \"money in\" and \"out\" \"money out\";\n * - split: \"Money out column\" and \"Money in column\" (first option -1 \"Choose...\").\n * Every label has a space, {\" \"}, between its text and its control.\n * Each change calls onChange with a new mapping; `mapping` is not changed.\n */\nfunction CsvControls({ records, mapping, onChange }: { records: CsvRecord[]; mapping: CsvMapping; onChange: (mapping: CsvMapping) => void }): ReactElement {\n  const names = columnNames(records, mapping.headerRow);\n\n  const colOptions = (firstText: string, firstValue: number) => (\n    <>\n      <option value={firstValue}>{firstText}</option>\n      {names.map((name, i) => (\n        <option key={i} value={i}>\n          {name}\n        </option>\n      ))}\n    </>\n  );\n\n  const setAmount = (amount: CsvMapping[\"amount\"]) => onChange({ ...mapping, amount });\n  const setDate = (date: number) => onChange({ ...mapping, date });\n  const setDescription = (description: number) => onChange({ ...mapping, description });\n\n  const amount = mapping.amount;\n\n  return (\n    <div className=\"import-form\">\n      <label>\n        Date column{\" \"}\n        <select value={mapping.date} onChange={(e) => setDate(Number(e.target.value))}>\n          {colOptions(\"Choose...\", -1)}\n        </select>\n      </label>\n      <label>\n        Description column{\" \"}\n        <select value={mapping.description} onChange={(e) => setDescription(Number(e.target.value))}>\n          {colOptions(\"None\", -1)}\n        </select>\n      </label>\n      <label>\n        Amounts are in{\" \"}\n        <select value={amount.kind} onChange={(e) => setAmount(e.target.value === \"split\" ? { kind: \"split\", out: -1, in: -1 } : { kind: \"single\", column: -1, positiveIs: \"in\" })}>\n          <option value=\"single\">One column</option>\n          <option value=\"split\">Separate out and in columns</option>\n        </select>\n      </label>\n      {amount.kind === \"single\" ? (\n        <>\n          <label>\n            Amount column{\" \"}\n            <select value={amount.column} onChange={(e) => setAmount({ ...amount, column: Number(e.target.value) })}>\n              {colOptions(\"Choose...\", -1)}\n            </select>\n          </label>\n          <label>\n            Positive amounts are{\" \"}\n            <select value={amount.positiveIs} onChange={(e) => setAmount({ ...amount, positiveIs: e.target.value as \"in\" | \"out\" })}>\n              <option value=\"in\">money in</option>\n              <option value=\"out\">money out</option>\n            </select>\n          </label>\n        </>\n      ) : (\n        <>\n          <label>\n            Money out column{\" \"}\n            <select value={amount.out} onChange={(e) => setAmount({ ...amount, out: Number(e.target.value) })}>\n              {colOptions(\"Choose...\", -1)}\n            </select>\n          </label>\n          <label>\n            Money in column{\" \"}\n            <select value={amount.in} onChange={(e) => setAmount({ ...amount, in: Number(e.target.value) })}>\n              {colOptions(\"Choose...\", -1)}\n            </select>\n          </label>\n        </>\n      )}\n    </div>\n  );\n}"}
```

→

```
OK: wrote 90 lines between the csv-controls markers; still to write: preview-table
```

### Tool write_function

```
{"marker":"preview-table","code":"/**\n * <div className=\"table-scroll\" tabIndex={0}> with a <table aria-label=\"Statement preview\">: header cells\n * Import, Date, Description, Amount (with className \"amount\"), Direction, then the first `shown` rows. For row i (number\n * n = i + 1):\n * - <input type=\"checkbox\" aria-label=\"Import row <n>\" checked={row.ticked}>, onTick(i, checked);\n * - formatDay(row.date) in a cell with className \"date\";\n * - in a cell with className \"name-cell\", row.description as React text, followed, when row.duplicate, by\n *   <span className=\"import-duplicate\">Already imported?</span>;\n * - formatCents(Math.abs(row.amountCents)) in a cell with className \"amount\";\n * - <select aria-label=\"Direction of row <n>\"> with \"in\" \"money in\" and \"out\" \"money out\", showing\n *   the sign of amountCents; a change calls onFlip(i), which reverses it.\n * When rows.length > shown, after that div (not inside it; return a fragment):\n * <button type=\"button\">Show more</button> calling onMore.\n */\nfunction PreviewTable({ rows, shown, onTick, onFlip, onMore }: { rows: PreviewRow[]; shown: number; onTick: (index: number, ticked: boolean) => void; onFlip: (index: number) => void; onMore: () => void }): ReactElement {\n  return (\n    <>\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-label=\"Statement preview\">\n          <thead>\n            <tr>\n              <th>Import</th>\n              <th>Date</th>\n              <th>Description</th>\n              <th className=\"amount\">Amount</th>\n              <th>Direction</th>\n            </tr>\n          </thead>\n          <tbody>\n            {rows.slice(0, shown).map((row, i) => {\n              const n = i + 1;\n              const direction = row.amountCents >= 0 ? \"in\" : \"out\";\n              return (\n                <tr key={i}>\n                  <td>\n                    <input\n                      type=\"checkbox\"\n                      aria-label={`Import row ${n}`}\n                      checked={row.ticked}\n                      onChange={(e) => onTick(i, e.target.checked)}\n                    />\n                  </td>\n                  <td className=\"date\">{formatDay(row.date)}</td>\n                  <td className=\"name-cell\">\n                    {row.description}\n                    {row.duplicate && <span className=\"import-duplicate\">Already imported?</span>}\n                  </td>\n                  <td className=\"amount\">{formatCents(Math.abs(row.amountCents))}</td>\n                  <td>\n                    <select\n                      aria-label={`Direction of row ${n}`}\n                      value={direction}\n                      onChange={(e) => {\n                        if (e.target.value !== direction) {\n                          onFlip(i);\n                        }\n                      }}\n                    >\n                      <option value=\"in\">money in</option>\n                      <option value=\"out\">money out</option>\n                    </select>\n                  </td>\n                </tr>\n              );\n            })}\n          </tbody>\n        </table>\n      </div>\n      {rows.length > shown && <button type=\"button\" onClick={onMore}>Show more</button>}\n    </>\n  );\n}"}
```

→

```
OK: wrote 72 lines between the preview-table markers; all functions written
```

## Stopped: every marker written
