target: packages/server/src/main.ts
markers: create-app-banks

## Functions

```ts
// FACTORY:BEGIN create-app-banks
/**
 * The banks of sandbox mode. configDir = join(home, ".config", "personalfinapp"), dir =
 * dataSetDir(dataDir, "sandbox"). Reads the keys with readPlaidKeys(configDir): success gives
 * client = createPlaidClient({ keys }) and setup null; a PlaidSetupError gives client null and
 * setup = its message (any other error rejects). Returns createBanks({ client, setup, dir,
 * configDir }). Never passes baseUrl.
 */
async function createAppBanks(dataDir: string, home: string): Promise<Banks> {
  throw new Error("not implemented");
}
// FACTORY:END create-app-banks
```

## Context

- createBanks: packages/server/src/banks.ts; createPlaidClient: packages/server/src/plaid-client.ts; readPlaidKeys, PlaidSetupError: packages/server/src/plaid-files.ts; dataSetDir: storage.ts. `join` is imported.

## Tests

packages/server/src/main.test.ts

## Constraints

No new imports. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
