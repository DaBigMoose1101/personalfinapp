target: packages/server/src/sample-data.ts
markers: sample-data-main

## Functions
```ts
/**
 * Writes the sample set for today's local date into the directory named by
 * resolveDataDir(process.env.FINAPP_DATA_DIR, homedir()), then prints
 * "Wrote <n> sample transactions to <dir>" to stdout, where <dir> is
 * dataSetDir(dataDir, "sample").
 * Never rejects: on failure it prints only the error's message (no stack trace) to stderr
 * and sets process.exitCode to 1.
 */
async function main(): Promise<void> {
  throw new Error("not implemented");
}
```

## Context
writeSampleData(dataDir, today) resolves to { transactions, ... } (sample.ts). packages/server/src/main.ts shows the same error-reporting pattern.

## Tests
packages/server/src/sample-data.test.ts

## Constraints
Use only what the target file already imports and declares. Add no functions, imports or exports. Keep each signature exactly. TypeScript with erasable syntax only; noUncheckedIndexedAccess is on.
