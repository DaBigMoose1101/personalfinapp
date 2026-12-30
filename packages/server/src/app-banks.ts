// Builds the banks of one Plaid set for the running app.
import { join } from "node:path";
import { createBanks, type Banks } from "./banks.ts";
import { plaidEnvironment, type PlaidSet } from "./plaid-environment.ts";
import { createPlaidClient, type PlaidClient } from "./plaid-client.ts";
import { PlaidSetupError, readPlaidKeys } from "./plaid-files.ts";
import { dataSetDir } from "./storage.ts";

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
  const environment = plaidEnvironment(set);
  const configDir = join(home, ".config", "personalfinapp");
  const dir = dataSetDir(dataDir, set);

  let client: PlaidClient | null = null;
  let setup: string | null = null;

  try {
    const keys = await readPlaidKeys(configDir, environment.secretName);
    client = createPlaidClient({ keys, baseUrl: environment.baseUrl });
  } catch (err) {
    if (err instanceof PlaidSetupError) {
      setup = err.message;
    } else {
      throw err;
    }
  }

  return createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile: environment.slotsFile });
}
// FACTORY:END create-app-banks
