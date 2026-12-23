target: packages/server/src/storage.ts
markers: write-file-atomic, list-transaction-months, read-transactions, write-transactions

## Current code
```ts
/**
 * Replaces the file at `path` with `text` (UTF-8) so a reader sees the old or the new file.
 * 1. Creates missing parent directories with mode 0o700 (mkdir recursive).
 * 2. Creates a uniquely named temporary file `<path>.<randomUUID()>.tmp`, in the same
 *    directory, with open(tmp, "wx", 0o600).
 * 3. Writes the text, flushes it to disk (handle.sync()), closes the handle.
 * 4. Renames the temporary file over `path`.
 * If anything after the temporary file's creation fails, closes the handle, removes the
 * temporary file and rejects with the original error (a cleanup failure must not replace it).
 * The old file is then untouched.
 */
export async function writeFileAtomic(path: string, text: string): Promise<void> {
  const parentDir = dirname(path);
  await mkdir(parentDir, { recursive: true, mode: 0o700 });

  const tmpPath = `${path}.${randomUUID()}.tmp`;
  let handle: Awaited<ReturnType<typeof open>> | undefined;

  try {
    handle = await open(tmpPath, "wx", 0o600);
    await handle.write(text);
    await handle.sync();
  } catch (originalError) {
    if (handle) {
      await handle.close().catch(() => {});
      await rm(tmpPath, { force: true }).catch(() => {});
    }
    throw originalError;
  }

  try {
    await handle!.close();
  } finally {
    await rename(tmpPath, path);
  }
}

/**
 * The months ("YYYY-MM", matching MONTH) that have a <dir>/transactions/<month>.jsonl,
 * oldest first. Every other name is ignored, and so are directories (read the entries with
 * withFileTypes). A missing transactions directory (code "ENOENT") resolves to []. Other
 * file system errors pass through.
 */
export async function listTransactionMonths(dir: string): Promise<string[]> {
  const transactionsDir = join(dir, "transactions");
  let entries: Awaited<ReturnType<typeof readdir>>;
  try {
    entries = await readdir(transactionsDir, { withFileTypes: true });
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as { code: string }).code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const months: string[] = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const match = entry.name.match(/^(\d{4}-\d{2})\.jsonl$/);
    if (match && MONTH.test(match[1])) {
      months.push(match[1]);
    }
  }
  return months.sort();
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
  const relPath = transactionFileName(month);
  const filePath = join(dir, relPath);

  let text: string;
  try {
    text = await readFile(filePath, "utf8");
  } catch (error: unknown) {
    if (
      error instanceof Error &&
      "code" in error &&
      (error as { code: string }).code === "ENOENT"
    ) {
      return [];
    }
    throw error;
  }

  const lines = text.split("\n");
  const seenIds = new Set<string>();
  const results: Transaction[] = [];

  for (let lineNum = 1; lineNum <= lines.length; lineNum++) {
    const line = lines[lineNum - 1];
    if (line.trim() === "") continue;

    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }

    const result = transactionSchema.safeParse(parsed);
    if (!result.success) {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }

    const tx = result.data;

    if (!tx.date.startsWith(month + "-")) {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }

    if (seenIds.has(tx.id)) {
      throw new DataFileError(`${relPath} is damaged: line ${lineNum}`);
    }
    seenIds.add(tx.id);

    results.push(tx);
  }

  return results;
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
  const relPath = transactionFileName(month);

  const seenIds = new Set<string>();
  for (let i = 0; i < transactions.length; i++) {
    const tx = transactions[i];

    const result = transactionSchema.safeParse(tx);
    if (!result.success) {
      throw new DataFileError(
        `Refusing to write ${relPath}: invalid item ${i}`,
      );
    }

    if (!tx.date.startsWith(month + "-")) {
      throw new DataFileError(
        `Refusing to write ${relPath}: invalid item ${i}`,
      );
    }

    if (seenIds.has(tx.id)) {
      throw new DataFileError(
        `Refusing to write ${relPath}: invalid item ${i}`,
      );
    }
    seenIds.add(tx.id);
  }

  const sorted = [...transactions].sort((a, b) => {
    if (a.date < b.date) return -1;
    if (a.date > b.date) return 1;
    if (a.id < b.id) return -1;
    if (a.id > b.id) return 1;
    return 0;
  });

  const text = sorted.map((tx) => JSON.stringify(tx)).join("\n");
  const finalText = sorted.length > 0 ? text + "\n" : "";

  await writeFileAtomic(join(dir, relPath), finalText);
}
```

## Failures
Test "removes the temporary file and keeps the original error when rename fails": a `target.<uuid>.tmp` file is left behind.
Type check:
```
(list-transaction-months) TS2322: Type 'Dirent<string>[]' is not assignable to type 'Dirent<NonSharedBuffer>[]'; TS2339: Property 'match' does not exist on type 'NonSharedBuffer'.
(read-transactions) TS18048: 'line' is possibly 'undefined'; TS2345: 'string | undefined' not assignable to 'string'.
(write-transactions) TS18048: 'tx' is possibly 'undefined' (3 places).
```

## Diagnosis and fixes
1. writeFileAtomic: close and rename are outside the cleanup. After open succeeds, put writeFile, sync, close and rename all inside one try; in the catch close the handle (ignore errors), rm(tmpPath, { force: true }) (ignore errors), then throw the original error. Use `handle.writeFile(text, "utf8")`, not `handle.write` (which may write only part).
2. listTransactionMonths: do not annotate `entries` with `Awaited<ReturnType<typeof readdir>>`. Declare and use it like `const entries = await readdir(transactionsDir, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => { if (error.code === "ENOENT") return []; throw error; });`. Skip only directories (`entry.isDirectory()`), not every non-file. `match[1]` is `string | undefined`: check it.
3. readTransactions: `const line = lines[lineNum - 1]!;` or iterate with `lines.entries()`.
4. writeTransactions: use `for (const [i, tx] of transactions.entries())`.

## Context
Types, constants (MONTH) and imports are at the top of packages/server/src/storage.ts.

## Tests
packages/server/src/storage.test.ts

## Constraints
Use only what the file already imports and declares. No new functions or imports. Keep signatures and doc comments. noUncheckedIndexedAccess is on.
