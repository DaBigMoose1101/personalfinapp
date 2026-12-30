target: packages/server/src/plaid-files.ts
markers: check-private-file

Your context is small. Do not read large files in full; everything needed is below.

## Functions (current code)
```ts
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
  const path = join(configDir, name);
  try {
    const { mode } = await stat(path);
    if ((mode & 0o077) !== 0) {
      throw new PlaidSetupError(
        `Other users can read ~/.config/personalfinapp/${name}. Run chmod 600 on it, then restart the app.`,
      );
    }
  } catch (err: unknown) {
    if (
      err != null &&
      typeof err === "object" &&
      "code" in err &&
      (err as { code: string }).code === "ENOENT"
    ) {
      return;
    }
    throw new PlaidSetupError(`Couldn't read ~/.config/personalfinapp/${name}.`);
  }
}
// FACTORY:END check-private-file
```

## Test output
checkPrivateFile with mode 0644: expected "Other users can read ~/.config/personalfinapp/<name>. Run chmod 600 on it, then restart the app." but got "Couldn't read ~/.config/personalfinapp/<name>."

## Diagnosis
The PlaidSetupError for the open mode is thrown inside the try, so the catch turns it into "Couldn't read".

## Fixes
1. Put only the stat call in the try (or rethrow PlaidSetupError first in the catch), so the mode error reaches the caller unchanged.

## Context
PlaidSetupError is a class in the same file.

## Tests
packages/server/src/plaid-files.test.ts (describe checkPrivateFile)

## Constraints
- No new functions or imports. Keep signatures.
