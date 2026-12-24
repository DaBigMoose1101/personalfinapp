target: packages/server/src/plaid-files.ts
markers: read-plaid-keys

## Current code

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
  const path = join(configDir, ".env");
  let handle: ReturnType<typeof open>;
  try {
    handle = await open(path, "r");
  } catch (err: unknown) {
    if (
      err != null &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "ENOENT"
    ) {
      throw new PlaidSetupError(
        "Add PLAID_CLIENT_ID and PLAID_SECRET to ~/.config/personalfinapp/.env, then restart the app.",
      );
    }
    throw new PlaidSetupError("Couldn't read ~/.config/personalfinapp/.env.");
  }

  try {
    const mode = (await handle.stat()).mode;
    if ((mode & 0o077) !== 0) {
      throw new PlaidSetupError(
        "Other users can read ~/.config/personalfinapp/.env. Run chmod 600 on it, then restart the app.",
      );
    }

    const text = await handle.readFile("utf8");
    const parsed = parseEnv(text);

    const clientId = (parsed.PLAID_CLIENT_ID ?? "").trim();
    const secret = (parsed.PLAID_SECRET ?? "").trim();

    if (!clientId || !secret) {
      throw new PlaidSetupError(
        "Add PLAID_CLIENT_ID and PLAID_SECRET to ~/.config/personalfinapp/.env, then restart the app.",
      );
    }

    return { clientId, secret };
  } finally {
    await handle.close();
  }
}
// FACTORY:END read-plaid-keys
```

## Diagnosis and fixes (with the output seen)

`error TS2739: Type 'FileHandle' is missing ... from type 'Promise<FileHandle>'`; test "reports any other read failure": got EISDIR instead of PlaidSetupError.
1. Type `handle` as `Awaited<ReturnType<typeof open>>`.
2. A failure of handle.stat() or handle.readFile() must become PlaidSetupError("Couldn't read ~/.config/personalfinapp/.env."). Add a catch after the try block that rethrows a PlaidSetupError unchanged and replaces anything else; keep closing the handle in finally.

## Context

PlaidSetupError is declared above the function.

## Tests

packages/server/src/plaid-files.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess: `array[i]` and `record[key]` are possibly undefined, so use `!` after you have checked.
