target: packages/server/src/storage.ts
markers: data-set-dir, invalid-value-message, write-file-atomic, read-data-file, write-data-file

## Functions
```ts
/**
 * The directory of one data set: <dataDir>/<set> (use path.join).
 */
export function dataSetDir(dataDir: string, set: DataSet): string {
  throw new Error("not implemented");
}

/**
 * Builds "<prefix>: invalid value at <path>", where <path> is the path of the error's first
 * issue joined with "." (for example "0.balanceCents"). If that path is empty, returns
 * "<prefix>: invalid value". Uses nothing else from the error (never its message or input).
 */
function invalidValueMessage(prefix: string, error: z.ZodError): string {
  throw new Error("not implemented");
}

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
  throw new Error("not implemented");
}

/**
 * Reads and validates <dir>/<file.name>.
 * A missing file (error code "ENOENT") resolves to file.empty(). Other file system errors
 * pass through unchanged. Text that is not valid JSON (including an empty file) rejects with
 * DataFileError("<name> is damaged: not valid JSON"). A value that fails file.schema rejects
 * with DataFileError(invalidValueMessage("<name> is damaged", error)). <name> is file.name.
 * No error carries the file's contents, in its message or as a `cause`.
 */
export async function readDataFile<T>(dir: string, file: DataFile<T>): Promise<T> {
  throw new Error("not implemented");
}

/**
 * Validates `value` with file.schema, then writes it to <dir>/<file.name> with
 * writeFileAtomic, as JSON indented by two spaces with a final newline.
 * An invalid value rejects with
 * DataFileError(invalidValueMessage("Refusing to write <name>", error)) and writes nothing
 * (no directory is created either).
 */
export async function writeDataFile<T>(dir: string, file: DataFile<T>, value: T): Promise<void> {
  throw new Error("not implemented");
}
```

## Context
Types, constants (MONTH, DataFileError, DataFile) and imports are at the top of packages/server/src/storage.ts (lines 1-65). `file.schema` is a zod 4 schema: use `safeParse`; `error.issues[0].path` is an array of keys and indices. `transactionSchema` is in packages/shared/src/schemas.ts.

## Tests
packages/server/src/storage.test.ts: dataSetDir, writeFileAtomic, readDataFile and writeDataFile

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
