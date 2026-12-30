target: packages/server/src/email-files.ts
markers: load-email-inboxes

## Functions

```ts
// FACTORY:BEGIN load-email-inboxes
/**
 * Reads the inboxes of <configDir>/<fileName>. A missing file: { inboxes: [], setup: null }.
 * In order: await checkPrivateFile(configDir, fileName), then readDataFile(configDir,
 * emailInboxesFile(fileName)). Writes nothing, creates nothing, never rejects:
 * - checkPrivateFile throws PlaidSetupError (others can read the file, or it can't be looked
 *   at): { inboxes: [], setup: that error's message };
 * - any failure of the read (damaged, unreadable): { inboxes: [], setup:
 *   `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.` }
 *   (a fixed message: nothing from the file or the error).
 */
export async function loadEmailInboxes(
  configDir: string,
  fileName: string,
): Promise<{ inboxes: MailAccount[]; setup: string | null }> {
  throw new Error("not implemented");
}
// FACTORY:END load-email-inboxes
```

## Context
checkPrivateFile: packages/server/src/plaid-files.ts around line 131. readDataFile: packages/server/src/storage.ts (rejects with DataFileError for a damaged file, file.empty() for a missing one). emailInboxesFile is defined above the stub.

## Tests
packages/server/src/email-files.test.ts

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
