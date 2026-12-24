target: packages/server/src/plaid-files.ts
markers: read-plaid-keys

## Functions

```ts
// FACTORY:BEGIN read-plaid-keys
/**
 * The keys in <configDir>/.env. Never reads process.env and never changes it.
 * Open the file with open(path, "r"), check (await handle.stat()).mode, then handle.readFile("utf8"),
 * and close the handle in a finally. Parse with parseEnv(text); PLAID_CLIENT_ID and PLAID_SECRET
 * are trimmed. Returns { clientId, secret }.
 * Rejects only with a PlaidSetupError, with one of these exact messages (no cause, no contents):
 * - the file does not exist (code "ENOENT"), or either key is missing or empty after trim:
 *   "Add PLAID_CLIENT_ID and PLAID_SECRET to ~/.config/personalfinapp/.env, then restart the app."
 * - (mode & 0o077) !== 0, checked before the content is read:
 *   "Other users can read ~/.config/personalfinapp/.env. Run chmod 600 on it, then restart the app."
 * - any other failure to open, stat or read it:
 *   "Couldn't read ~/.config/personalfinapp/.env."
 */
export async function readPlaidKeys(configDir: string): Promise<PlaidKeys> {
  throw new Error("not implemented");
}
// FACTORY:END read-plaid-keys
```

## Context

- PlaidKeys and PlaidSetupError are declared above the stub. open, join, parseEnv (node:util) are imported.

## Tests

packages/server/src/plaid-files.test.ts

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
