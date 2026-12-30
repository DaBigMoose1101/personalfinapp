// What differs between the two Plaid sets.

export type PlaidSet = "sandbox" | "production";

export type PlaidEnvironment = {
  baseUrl: string;
  /** The name of the secret in the .env file. */
  secretName: "PLAID_SECRET" | "PLAID_PRODUCTION_SECRET";
  /** File name in the config directory. */
  itemsFile: string;
  /** File name in the config directory, or null where connection slots are not counted. */
  slotsFile: string | null;
};

// FACTORY:BEGIN plaid-environment
/**
 * The settings of one Plaid set, a new object on each call:
 * - "sandbox": baseUrl "https://sandbox.plaid.com", secretName "PLAID_SECRET",
 *   itemsFile "plaid-items.sandbox.json", slotsFile null;
 * - "production": baseUrl "https://production.plaid.com", secretName "PLAID_PRODUCTION_SECRET",
 *   itemsFile "plaid-items.production.json", slotsFile "plaid-slots.production.json".
 */
export function plaidEnvironment(set: PlaidSet): PlaidEnvironment {
  switch (set) {
    case "sandbox":
      return {
        baseUrl: "https://sandbox.plaid.com",
        secretName: "PLAID_SECRET",
        itemsFile: "plaid-items.sandbox.json",
        slotsFile: null,
      };
    case "production":
      return {
        baseUrl: "https://production.plaid.com",
        secretName: "PLAID_PRODUCTION_SECRET",
        itemsFile: "plaid-items.production.json",
        slotsFile: "plaid-slots.production.json",
      };
  }
}
// FACTORY:END plaid-environment
