target: packages/server/src/banks.ts
markers: create-banks

Your context is small. Do not read large files in full; everything needed is below.

## Functions (current code)
```ts
// FACTORY:BEGIN create-banks
/**
 * Reads the stored banks, slots and sync state and returns new BankManager(options, items,
 * syncStates, slots), with options.setup replaced by the setup message if a file is unusable.
 * setup starts as options.setup. In this order, each in its own try:
 * - items: await checkPrivateFile(options.configDir, options.itemsFile), then
 *   readDataFile(options.configDir, plaidItemsFile(options.itemsFile));
 * - slots, only when options.slotsFile is not null: the same with options.slotsFile and
 *   plaidSlotsFile;
 * - sync state: readDataFile(options.dir, SYNC_STATE_FILE) (no permission check).
 * A PlaidSetupError or DataFileError from a try makes its message the setup message and leaves
 * that list [] (a damaged or exposed file is never written: every write is refused by setup).
 * A file that failed its check is not read. Other errors reject. Makes no request.
 */
export async function createBanks(options: BanksOptions): Promise<Banks> {
  let items: PlaidItem[] = [];
  let slots: PlaidSlot[] = [];
  let syncStates: SyncState[] = [];
  let setup: string | null = options.setup;

  // Read items
  try {
    await checkPrivateFile(options.configDir, options.itemsFile);
    items = await readDataFile(options.configDir, plaidItemsFile(options.itemsFile));
  } catch (error) {
    if (error instanceof PlaidSetupError || error instanceof DataFileError) {
      setup = bankErrorMessage(error);
      items = [];
    } else {
      throw error;
    }
  }

  // Read slots (only when options.slotsFile is not null)
  if (options.slotsFile !== null) {
    try {
      await checkPrivateFile(options.configDir, options.slotsFile);
      slots = await readDataFile(options.configDir, plaidSlotsFile(options.slotsFile));
    } catch (error) {
      if (error instanceof PlaidSetupError || error instanceof DataFileError) {
        setup = bankErrorMessage(error);
        slots = [];
      } else {
        throw error;
      }
    }
  }

  // Read sync state
  try {
    syncStates = await readDataFile(options.dir, SYNC_STATE_FILE);
  } catch (error) {
    if (error instanceof PlaidSetupError || error instanceof DataFileError) {
      setup = bankErrorMessage(error);
      syncStates = [];
    } else {
      throw error;
    }
  }

  return new BankManager({ ...options, setup }, items, syncStates, slots);
}
// FACTORY:END create-banks
```

## Test output
Expected setup "plaid-items.sandbox.json is damaged: not valid JSON", received "Couldn't save the bank's data.". Same for "Other users can read ...".

## Diagnosis
bankErrorMessage() does not know PlaidSetupError, so it returns the generic text.

## Fixes
1. In every catch, set setup = error.message (for PlaidSetupError and DataFileError), not bankErrorMessage(error).
2. The sync state catch only needs DataFileError.

## Context
PlaidSetupError and DataFileError are Error subclasses whose message is the text to show.

## Tests
packages/server/src/banks.test.ts (createBanks, unusable secret files)

## Constraints
- No new functions or imports. Keep signatures.
