target: packages/server/src/storage.ts
markers: transaction-file-name, list-transaction-months, read-transactions, write-transactions

## Functions
```ts
/**
 * The name, relative to a data set directory, of one month's file:
 * "transactions/<month>.jsonl". A month that does not match MONTH (for example "2026-13",
 * "2026-1", "../x") throws RangeError("Month must look like 2026-12").
 */
function transactionFileName(month: string): string {
  throw new Error("not implemented");
}

/**
 * The months ("YYYY-MM", matching MONTH) that have a <dir>/transactions/<month>.jsonl,
 * oldest first. Every other name is ignored, and so are directories (read the entries with
 * withFileTypes). A missing transactions directory (code "ENOENT") resolves to []. Other
 * file system errors pass through.
 */
export async function listTransactionMonths(dir: string): Promise<string[]> {
  throw new Error("not implemented");
}

/**
 * Reads one month's file: one JSON transaction per line, returned in file order.
 * transactionFileName(month) is called first, so a malformed month rejects with its
 * RangeError before the disk is touched. A missing file (code "ENOENT") resolves to [];
 * other file system errors pass through. Lines that are blank (empty after trim) are skipped.
 * A line that is bad JSON, fails transactionSchema, has a date outside `month`, or repeats an
 * earlier line's id rejects with DataFileError("transactions/<month>.jsonl is damaged: line <n>"),
 * where n counts from 1 and includes blank lines. No error carries file contents.
 */
export async function readTransactions(dir: string, month: string): Promise<Transaction[]> {
  throw new Error("not implemented");
}

/**
 * Replaces one month's file, using writeFileAtomic: one JSON object per line, sorted by
 * `date` then `id` (plain string comparison with < and >, not localeCompare), each line ending
 * in "\n". An empty array writes an empty file. The input array is not changed.
 * transactionFileName(month) is called first (RangeError for a malformed month). Then items
 * are checked in input order; one that fails transactionSchema, has a date outside `month`, or
 * repeats an earlier id rejects with
 * DataFileError("Refusing to write transactions/<month>.jsonl: invalid item <index>")
 * (index from 0) and nothing is written.
 */
export async function writeTransactions(
  dir: string,
  month: string,
  transactions: Transaction[],
): Promise<void> {
  throw new Error("not implemented");
}
```

## Context
Types, constants (MONTH, DataFileError, DataFile) and imports are at the top of packages/server/src/storage.ts (lines 1-65). `file.schema` is a zod 4 schema: use `safeParse`; `error.issues[0].path` is an array of keys and indices. `transactionSchema` is in packages/shared/src/schemas.ts. writeFileAtomic(path, text) in the same file is already written.

## Tests
packages/server/src/storage.test.ts: listTransactionMonths, readTransactions, writeTransactions, malformed months

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
