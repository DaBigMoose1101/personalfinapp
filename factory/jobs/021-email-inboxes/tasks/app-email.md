target: packages/server/src/app-email.ts
markers: newest-transaction-date, create-app-email

## Functions

```ts
// FACTORY:BEGIN newest-transaction-date
/**
 * The largest `date` of the stored transactions of the data set directory `dir`
 * ((await readDataSet(dir)).transactions), or null when there are none or reading fails.
 */
export async function newestTransactionDate(dir: string): Promise<string | null> {
  throw new Error("not implemented");
}
// FACTORY:END newest-transaction-date

// FACTORY:BEGIN create-app-email
/**
 * configDir = join(home, ".config", "personalfinapp"). "sample": createEmail({ source:
 * createSampleSource(() => newestTransactionDate(dataSetDir(dataDir, "sample"))), sample: true,
 * configDir, fileName: emailInboxesFileName("sandbox") }) (the name is never used in sample
 * mode). Otherwise createEmail({ source: createImapSource() (NO argument: the real hosts),
 * sample: false, configDir, fileName: emailInboxesFileName(set) }). Contacts nothing.
 */
export async function createAppEmail(dataDir: string, home: string, set: DataSet): Promise<Email> {
  throw new Error("not implemented");
}
// FACTORY:END create-app-email
```

## Context
readDataSet(dir): packages/server/src/overview.ts, resolves { accounts, transactions, labels }; transactions have `date` "YYYY-MM-DD". dataSetDir(dataDir, set): storage.ts. createEmail and EmailOptions: email.ts. createSampleSource: sample-mail.ts. createImapSource: imap-source.ts.

## Tests
packages/server/src/app-email.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
