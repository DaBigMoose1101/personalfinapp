target: packages/web/src/import-form.ts
markers: account-choice, is-pdf-file, column-names, mapping-complete, preview-rows

## Functions

```ts
/**
 * The selected account: `choice` if it is "new" or the id of one of `imported`; else the first of
 * `imported`'s ids, or "new" when there are none.
 */
export function accountChoice(choice: string, imported: Account[]): string {
  throw new Error("not implemented");
}

/**
 * True if the file's first five bytes are "%PDF-" (read with file.slice(0, 5).text()).
 */
export async function isPdfFile(file: Blob): Promise<boolean> {
  throw new Error("not implemented");
}

/**
 * The option text for each column, as many as the longest of the first 20 records. With headerRow
 * >= 0: that record's cell, trimmed, or "Column <n>" (n from 1) when empty. With -1: "Column <n>:
 * <the first record's cell, trimmed, first 30 characters>", or "Column <n>" when that is empty.
 */
export function columnNames(records: CsvRecord[], headerRow: number): string[] {
  throw new Error("not implemented");
}

/**
 * True if the date column and the amount column (or both out and in) are chosen, that is >= 0.
 * The description may be -1.
 */
export function mappingComplete(mapping: CsvMapping): boolean {
  throw new Error("not implemented");
}

/**
 * The rows of the preview. For each row i: amountCents is reversed if edits.get(i)?.flipped;
 * duplicate = duplicateRows(those rows, existing)[i]; ticked = edits.get(i)?.ticked ?? !duplicate.
 * Does not change its inputs.
 */
export function previewRows(rows: ImportRow[], existing: Transaction[], edits: RowEdits): PreviewRow[] {
  throw new Error("not implemented");
}
```

## Context

Types are at the top of the target. duplicateRows is in packages/shared/src/statement.ts.

## Tests

packages/web/src/import.test.tsx: describe block 'import-form'.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess. No zod.
