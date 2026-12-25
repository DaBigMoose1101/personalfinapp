target: packages/web/src/import-form.ts
markers: account-choice, preview-rows

## Current code

```ts
/**
 * The selected account: `choice` if it is "new" or the id of one of `imported`; else the first of
 * `imported`'s ids, or "new" when there are none.
 */
export function accountChoice(choice: string, imported: Account[]): string {
  if (choice === "new") return "new";
  if (imported.some((a) => a.id === choice)) return choice;
  if (imported.length > 0) return imported[0].id;
  return "new";
}

/**
 * The rows of the preview. For each row i: amountCents is reversed if edits.get(i)?.flipped;
 * duplicate = duplicateRows(those rows, existing)[i]; ticked = edits.get(i)?.ticked ?? !duplicate.
 * Does not change its inputs.
 */
export function previewRows(rows: ImportRow[], existing: Transaction[], edits: RowEdits): PreviewRow[] {
  const adjustedRows = rows.map((row, i) => {
    const flip = edits.get(i)?.flipped;
    return { ...row, amountCents: flip ? -row.amountCents : row.amountCents };
  });

  const duplicates = duplicateRows(adjustedRows, existing);

  return adjustedRows.map((row, i) => {
    const edit = edits.get(i);
    const ticked = edit?.ticked ?? !duplicates[i];
    return { ...row, duplicate: duplicates[i], ticked };
  });
}
```

## Diagnosis and fixes

tsc: account-choice `imported[0].id` "possibly undefined" (use imported[0]!.id). preview-rows: `duplicate` is `boolean | undefined` (use duplicates[i]!).

## Context

PreviewRow = ImportRow & { ticked: boolean; duplicate: boolean }.

## Tests

packages/web/src/import.test.tsx

## Constraints

Fix only what is listed; keep signatures and doc comments. No new functions, classes or imports. Strict TypeScript with noUncheckedIndexedAccess: indexing an array or regex match gives `T | undefined`; use `!` where the index is known to be valid. Never `any`. Everything you need is here: don't read files. Call write_function once per marker, without deliberating at length.
