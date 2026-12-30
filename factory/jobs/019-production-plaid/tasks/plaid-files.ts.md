target: packages/server/src/plaid-files.ts
markers: read-plaid-keys, check-private-file

## Functions
```ts
// FACTORY:BEGIN read-plaid-keys
/**
 * The keys in <configDir>/.env. Never reads process.env and never changes it.
 * Open the file with open(path, "r"), check (await handle.stat()).mode, then handle.readFile("utf8"),
 * and close the handle in a finally. Parse with parseEnv(text); PLAID_CLIENT_ID and the variable
 * named by `secretName` are trimmed. Returns { clientId, secret }. The other secret is never read
 * or used, even when the wanted one is missing.
 * Rejects only with a PlaidSetupError, with one of these exact messages (no cause, no contents),
 * where <secretName> is the value of the argument:
 * - the file does not exist (code "ENOENT"), or either value is missing or empty after trim:
 *   "Add PLAID_CLIENT_ID and <secretName> to ~/.config/personalfinapp/.env, then restart the app."
 * - (mode & 0o077) !== 0, checked before the content is read:
 *   "Other users can read ~/.config/personalfinapp/.env. Run chmod 600 on it, then restart the app."
 * - any other failure to open, stat or read it:
 *   "Couldn't read ~/.config/personalfinapp/.env."
 */
export async function readPlaidKeys(
  configDir: string,
  secretName: "PLAID_SECRET" | "PLAID_PRODUCTION_SECRET",
): Promise<PlaidKeys> {
  throw new Error("not implemented");
}
// FACTORY:END read-plaid-keys

// FACTORY:BEGIN check-private-file
/**
 * Refuses a config file that others can use. Calls stat (node:fs/promises, follows links) on
 * join(configDir, name); never opens or reads the file and never changes it.
 * - it does not exist (code "ENOENT"): resolves;
 * - (mode & 0o077) !== 0: rejects with PlaidSetupError("Other users can read
 *   ~/.config/personalfinapp/<name>. Run chmod 600 on it, then restart the app.") (one line);
 * - any other stat failure: rejects with PlaidSetupError("Couldn't read ~/.config/personalfinapp/<name>.").
 * <name> is the argument. No cause is attached. Otherwise resolves.
 */
export async function checkPrivateFile(configDir: string, name: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END check-private-file
```

## Context
PlaidKeys and PlaidSetupError are at the top of packages/server/src/plaid-files.ts. open, stat, join and parseEnv are imported.

The previous version of `read-plaid-keys` (before this change; adapt it to the new doc comment above):
```ts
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
  let handle: Awaited<ReturnType<typeof open>>;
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
  } catch (err: unknown) {
    if (err instanceof PlaidSetupError) {
      throw err;
    }
    throw new PlaidSetupError("Couldn't read ~/.config/personalfinapp/.env.");
  } finally {
    await handle.close();
  }
}
```

## Tests
packages/server/src/plaid-files.test.ts

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

