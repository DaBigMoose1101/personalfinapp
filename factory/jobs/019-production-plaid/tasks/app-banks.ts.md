target: packages/server/src/app-banks.ts
markers: create-app-banks

## Functions
```ts
// FACTORY:BEGIN create-app-banks
/**
 * The banks of one Plaid set. environment = plaidEnvironment(set), configDir = join(home,
 * ".config", "personalfinapp"), dir = dataSetDir(dataDir, set). Reads the keys with
 * readPlaidKeys(configDir, environment.secretName): success gives client = createPlaidClient({
 * keys, baseUrl: environment.baseUrl }) (baseUrl is always passed) and setup null; a
 * PlaidSetupError gives client null and setup = its message (any other error rejects). Returns
 * createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile:
 * environment.slotsFile }). Makes no request.
 */
export async function createAppBanks(dataDir: string, home: string, set: PlaidSet): Promise<Banks> {
  throw new Error("not implemented");
}
// FACTORY:END create-app-banks
```

## Context
Your context is small: read only what you need, not whole large files.
plaidEnvironment: packages/server/src/plaid-environment.ts. readPlaidKeys, PlaidSetupError: plaid-files.ts. createPlaidClient: plaid-client.ts. createBanks and BanksOptions: banks.ts. dataSetDir: storage.ts. All imported already.

The previous version of `create-app-banks` (before this change; adapt it to the new doc comment above):
```ts
/**
 * The banks of sandbox mode. configDir = join(home, ".config", "personalfinapp"), dir =
 * dataSetDir(dataDir, "sandbox"). Reads the keys with readPlaidKeys(configDir): success gives
 * client = createPlaidClient({ keys }) and setup null; a PlaidSetupError gives client null and
 * setup = its message (any other error rejects). Returns createBanks({ client, setup, dir,
 * configDir }). Never passes baseUrl.
 */
async function createAppBanks(dataDir: string, home: string): Promise<Banks> {
  const configDir = join(home, ".config", "personalfinapp");
  const dir = dataSetDir(dataDir, "sandbox");

  let client: PlaidClient | null = null;
  let setup: string | null = null;

  try {
    const keys = await readPlaidKeys(configDir);
    client = createPlaidClient({ keys });
  } catch (err) {
    if (err instanceof PlaidSetupError) {
      setup = err.message;
    } else {
      throw err;
    }
  }

  return createBanks({ client, setup, dir, configDir });
}
```

## Tests
packages/server/src/app-banks.test.ts

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

