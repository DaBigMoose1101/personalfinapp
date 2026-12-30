# implement app-banks.ts

target: packages/server/src/app-banks.ts
markers: create-app-banks

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief:

1. Target file: `packages/server/src/app-banks.ts`
2. Marker: `create-app-banks`
3. I need to implement the `createAppBanks` function based on the new doc comment

The new doc comment says:
- `environment = plaidEnvironment(set)`
- `configDir = join(home, ".config", "personalfinapp")`
- `dir = dataSetDir(dataDir, set)`
- Reads keys with `readPlaidKeys(configDir, environment.secretName)`
- Success: `client = createPlaidClient({ keys, baseUrl: environment.baseUrl })` and `setup = null`
- `PlaidSetupError`: `client = null` and `setup = err.message`
- Any other error rejects
- Returns `createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile: environment.slotsFile })`
- Makes no request

I need to:
1. Read the current file to see imports and context
2. Read `plaid-environment.ts` to understand the `PlaidSet` type and `plaidEnvironment` function
3. Read `plaid-files.ts` to understand `readPlaidKeys` signature (now takes `secretName` parameter)
4. Read `banks.ts` to understand `createBanks` and `BanksOptions` (now has `itemsFile` and `slotsFile`)
5. Implement the function

Let me start by reading the relevant files.

### Tool read_file

```
{"path":"packages/server/src/app-banks.ts"}
```

→

```
    1  // Builds the banks of one Plaid set for the running app.
    2  import { join } from "node:path";
    3  import { createBanks, type Banks } from "./banks.ts";
    4  import { plaidEnvironment, type PlaidSet } from "./plaid-environment.ts";
    5  import { createPlaidClient, type PlaidClient } from "./plaid-client.ts";
    6  import { PlaidSetupError, readPlaidKeys } from "./plaid-files.ts";
    7  import { dataSetDir } from "./storage.ts";
    8  
    9  // FACTORY:BEGIN create-app-banks
   10  /**
   11   * The banks of one Plaid set. environment = plaidEnvironment(set), configDir = join(home,
   12   * ".config", "personalfinapp"), dir = dataSetDir(dataDir, set). Reads the keys with
   13   * readPlaidKeys(configDir, environment.secretName): success gives client = createPlaidClient({
   14   * keys, baseUrl: environment.baseUrl }) (baseUrl is always passed) and setup null; a
   15   * PlaidSetupError gives client null and setup = its message (any other error rejects). Returns
   16   * createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile:
   17   * environment.slotsFile }). Makes no request.
   18   */
   19  export async function createAppBanks(dataDir: string, home: string, set: PlaidSet): Promise<Banks> {
   20    throw new Error("not implemented");
   21  }
   22  // FACTORY:END create-app-banks
```

### Tool read_file

```
{"path":"packages/server/src/plaid-environment.ts"}
```

→

```
    1  // What differs between the two Plaid sets.
    2  
    3  export type PlaidSet = "sandbox" | "production";
    4  
    5  export type PlaidEnvironment = {
    6    baseUrl: string;
    7    /** The name of the secret in the .env file. */
    8    secretName: "PLAID_SECRET" | "PLAID_PRODUCTION_SECRET";
    9    /** File name in the config directory. */
   10    itemsFile: string;
   11    /** File name in the config directory, or null where connection slots are not counted. */
   12    slotsFile: string | null;
   13  };
   14  
   15  // FACTORY:BEGIN plaid-environment
   16  /**
   17   * The settings of one Plaid set, a new object on each call:
   18   * - "sandbox": baseUrl "https://sandbox.plaid.com", secretName "PLAID_SECRET",
   19   *   itemsFile "plaid-items.sandbox.json", slotsFile null;
   20   * - "production": baseUrl "https://production.plaid.com", secretName "PLAID_PRODUCTION_SECRET",
   21   *   itemsFile "plaid-items.production.json", slotsFile "plaid-slots.production.json".
   22   */
   23  export function plaidEnvironment(set: PlaidSet): PlaidEnvironment {
   24    switch (set) {
   25      case "sandbox":
   26        return {
   27          baseUrl: "https://sandbox.plaid.com",
   28          secretName: "PLAID_SECRET",
   29          itemsFile: "plaid-items.sandbox.json",
   30          slotsFile: null,
   31        };
   32      case "production":
   33        return {
   34          baseUrl: "https://production.plaid.com",
   35          secretName: "PLAID_PRODUCTION_SECRET",
   36          itemsFile: "plaid-items.production.json",
   37          slotsFile: "plaid-slots.production.json",
   38        };
   39    }
   40  }
   41  // FACTORY:END plaid-environment
```

### Tool read_file

```
{"path":"packages/server/src/plaid-files.ts"}
```

→

```
    1  // The only files with secrets: the Plaid keys and the banks' access tokens. Both live in the
    2  // config directory, <home>/.config/personalfinapp, never in the data directory.
    3  import { open, stat } from "node:fs/promises";
    4  import { join } from "node:path";
    5  import { parseEnv } from "node:util";
    6  import { z } from "zod";
    7  import type { DataFile } from "./storage.ts";
    8  
    9  export type PlaidKeys = { clientId: string; secret: string };
   10  
   11  /** Something the user must fix before Plaid can be used. Never carries file contents. */
   12  export class PlaidSetupError extends Error {
   13    override name = "PlaidSetupError";
   14  }
   15  
   16  /** One connected bank and its access token. */
   17  export type PlaidItem = {
   18    itemId: string;
   19    accessToken: string;
   20    institutionId: string | null;
   21    institution: string;
   22  };
   23  
   24  const plaidItemSchema = z.strictObject({
   25    itemId: z.string().min(1),
   26    accessToken: z.string().min(1),
   27    institutionId: z.string().min(1).nullable(),
   28    institution: z.string().min(1),
   29  });
   30  
   31  const plaidItemsSchema = z
   32    .array(plaidItemSchema)
   33    .refine((items) => new Set(items.map((item) => item.itemId)).size === items.length);
   34  
   35  /** The items file of one Plaid set (plaid-environment.ts has the names). */
   36  export const plaidItemsFile = (name: string): DataFile<PlaidItem[]> => ({
   37    name,
   38    schema: plaidItemsSchema,
   39    empty: () => [],
   40  });
   41  
   42  /** One of Plaid's permanent connection slots that was used. Holds no token. */
   43  export type PlaidSlot = { usedAt: string; institution: string };
   44  
   45  const plaidSlotsSchema = z.array(z.strictObject({ usedAt: z.iso.datetime(), institution: z.string().min(1) }));
   46  
   47  /** The record of used slots. It is only ever appended to. */
   48  export const plaidSlotsFile = (name: string): DataFile<PlaidSlot[]> => ({
   49    name,
   50    schema: plaidSlotsSchema,
   51    empty: () => [],
   52  });
   53  
   54  // FACTORY:BEGIN read-plaid-keys
   55  /**
   56   * The keys in <configDir>/.env. Never reads process.env and never changes it.
   57   * Open the file with open(path, "r"), check (await handle.stat()).mode, then handle.readFile("utf8"),
   58   * and close the handle in a finally. Parse with parseEnv(text); PLAID_CLIENT_ID and the variable
   59   * named by `secretName` are trimmed. Returns { clientId, secret }. The other secret is never read
   60   * or used, even when the wanted one is missing.
   61   * Rejects only with a PlaidSetupError, with one of these exact messages (no cause, no contents),
   62   * where <secretName> is the value of the argument:
   63   * - the file does not exist (code "ENOENT"), or either value is missing or empty after trim:
   64   *   "Add PLAID_CLIENT_ID and <secretName> to ~/.config/personalfinapp/.env, then restart the app."
   65   * - (mode & 0o077) !== 0, checked before the content is read:
   66   *   "Other users can read ~/.config/personalfinapp/.env. Run chmod 600 on it, then restart the app."
   67   * - any other failure to open, stat or read it:
   68   *   "Couldn't read ~/.config/personalfinapp/.env."
   69   */
   70  export async function readPlaidKeys(
   71    configDir: string,
   72    secretName: "PLAID_SECRET" | "PLAID_PRODUCTION_SECRET",
   73  ): Promise<PlaidKeys> {
   74    const path = join(configDir, ".env");
   75    let handle: Awaited<ReturnType<typeof open>>;
   76    try {
   77      handle = await open(path, "r");
   78    } catch (err: unknown) {
   79      if (
   80        err != null &&
   81        typeof err === "object" &&
   82        "code" in err &&
   83        (err as { code: string }).code === "ENOENT"
   84      ) {
   85        throw new PlaidSetupError(
   86          `Add PLAID_CLIENT_ID and ${secretName} to ~/.config/personal
```

### Tool read_file

```
{"path":"packages/server/src/banks.ts"}
```

→

```
    1  // The connected banks: connecting through Plaid Hosted Link, syncing, and what the dashboard sees.
    2  import type { BankState, SlotUse } from "@finapp/shared/banks";
    3  import { applyBankUpdate, fetchBank, SYNC_STATE_FILE, type SyncState } from "./bank-sync.ts";
    4  import { PlaidError, type LinkResult, type PlaidClient } from "./plaid-client.ts";
    5  import {
    6    checkPrivateFile,
    7    PlaidSetupError,
    8    plaidItemsFile,
    9    plaidSlotsFile,
   10    type PlaidItem,
   11    type PlaidSlot,
   12  } from "./plaid-files.ts";
   13  import { DataFileError, readDataFile, writeDataFile, type DataFile } from "./storage.ts";
   14  
   15  export const BUSY_MESSAGE = "The app is already working on your banks. Wait until it finishes.";
   16  export const NOT_CONNECTED_MESSAGE = "The bank wasn't connected.";
   17  export const ALREADY_CONNECTED_MESSAGE = "That bank is already connected.";
   18  export const UNKNOWN_BANK_MESSAGE = "That bank isn't connected.";
   19  export const NO_SIGN_IN_NEEDED_MESSAGE = "That bank doesn't need a new sign-in.";
   20  export const SIGN_IN_UNFINISHED_MESSAGE = "The sign-in wasn't finished. Try again.";
   21  export const SLOT_NOT_RECORDED_MESSAGE = "The bank was connected, but its connection slot couldn't be recorded.";
   22  export const STILL_HAS_ACCESS_MESSAGE = "Plaid may still have access to this bank. Remove it at my.plaid.com.";
   23  /** The production Items of Plaid's Trial plan. Removing one does not free its slot. */
   24  export const SLOT_LIMIT = 10;
   25  
   26  export const LINK_CHECK_MS = 2000;
   27  export const LINK_TIMEOUT_MS = 30 * 60 * 1000;
   28  export const HISTORY_WAIT_MS = 5000;
   29  /** How often a new bank's first sync is repeated while its history is incomplete. */
   30  export const HISTORY_REPEATS = 12;
   31  export const REFRESH_WAIT_MS = 3000;
   32  
   33  export class BankError extends Error {
   34    override name = "BankError";
   35    status: 404 | 409 | 502;
   36    constructor(message: string, status: 404 | 409 | 502) {
   37      super(message);
   38      this.status = status;
   39    }
   40  }
   41  
   42  export type Banks = {
   43    state(): BankState;
   44    connect(): Promise<BankState>;
   45    signIn(bankId: string): Promise<BankState>;
   46    cancel(): BankState;
   47    sync(options: { refresh: boolean }): BankState;
   48    close(): Promise<void>;
   49  };
   50  
   51  export type BanksOptions = {
   52    client: PlaidClient | null;
   53    setup: string | null;
   54    /** The data set directory. */
   55    dir: string;
   56    configDir: string;
   57    /** The name of this set's items file in configDir. */
   58    itemsFile: string;
   59    /** The name of the slots file in configDir, or null where slots are not counted. */
   60    slotsFile: string | null;
   61    now?: () => Date;
   62    /** Resolves after `ms`, or at once when the signal aborts. Replaced in tests. */
   63    wait?: (ms: number, signal: AbortSignal) => Promise<void>;
   64  };
   65  
   66  type LinkDone = Extract<LinkResult, { status: "done" }>;
   67  
   68  /**
   69   * What to tell the user about a failure. A PlaidError by code:
   70   * "UNREACHABLE": "Couldn't reach Plaid. Try again."
   71   * "INVALID_API_KEYS": "Plaid refused the keys. Check ~/.config/personalfinapp/.env, then restart the app."
   72   * "ITEM_LOGIN_REQUIRED": "This bank needs a new sign-in."
   73   * any other code or null: "Plaid couldn't complete the request. Try again later."
   74   * A DataFileError: its message. Anything else: "Couldn't save the bank's data."
   75   */
   76  export function bankErrorMessage(error: unknown): string {
   77    if (error instanceof PlaidError) {
   78      switch (error.code) {
   79        case "UNREACHABLE":
   80          return "Couldn't reach Plaid. Try again.";
   81        case "INVALID_API_KEYS":
   82          return "Plaid refused the keys. Check ~/.config/per
```

## Turn 2 (tool_calls)

### Thinking

Now I have all the context I need. Let me implement the `createAppBanks` function:

1. Get `environment = plaidEnvironment(set)`
2. `configDir = join(home, ".config", "personalfinapp")`
3. `dir = dataSetDir(dataDir, set)`
4. Try to read keys with `readPlaidKeys(configDir, environment.secretName)`
5. Success: `client = createPlaidClient({ keys, baseUrl: environment.baseUrl })`, `setup = null`
6. `PlaidSetupError`: `client = null`, `setup = err.message`
7. Other errors: throw them
8. Return `createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile: environment.slotsFile })`

Let me write this function.

### Tool write_function

```
{"marker":"create-app-banks","code":"// FACTORY:BEGIN create-app-banks\n/**\n * The banks of one Plaid set. environment = plaidEnvironment(set), configDir = join(home,\n * \".config\", \"personalfinapp\"), dir = dataSetDir(dataDir, set). Reads the keys with\n * readPlaidKeys(configDir, environment.secretName): success gives client = createPlaidClient({\n * keys, baseUrl: environment.baseUrl }) (baseUrl is always passed) and setup null; a\n * PlaidSetupError gives client null and setup = its message (any other error rejects). Returns\n * createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile:\n * environment.slotsFile }). Makes no request.\n */\nexport async function createAppBanks(dataDir: string, home: string, set: PlaidSet): Promise<Banks> {\n  const environment = plaidEnvironment(set);\n  const configDir = join(home, \".config\", \"personalfinapp\");\n  const dir = dataSetDir(dataDir, set);\n\n  let client: PlaidClient | null = null;\n  let setup: string | null = null;\n\n  try {\n    const keys = await readPlaidKeys(configDir, environment.secretName);\n    client = createPlaidClient({ keys, baseUrl: environment.baseUrl });\n  } catch (err) {\n    if (err instanceof PlaidSetupError) {\n      setup = err.message;\n    } else {\n      throw err;\n    }\n  }\n\n  return createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile: environment.slotsFile });\n}\n// FACTORY:END create-app-banks"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code I'm submitting. Let me fix that.

### Tool write_function

```
{"marker":"create-app-banks","code":"/**\n * The banks of one Plaid set. environment = plaidEnvironment(set), configDir = join(home,\n * \".config\", \"personalfinapp\"), dir = dataSetDir(dataDir, set). Reads the keys with\n * readPlaidKeys(configDir, environment.secretName): success gives client = createPlaidClient({\n * keys, baseUrl: environment.baseUrl }) (baseUrl is always passed) and setup null; a\n * PlaidSetupError gives client null and setup = its message (any other error rejects). Returns\n * createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile:\n * environment.slotsFile }). Makes no request.\n */\nexport async function createAppBanks(dataDir: string, home: string, set: PlaidSet): Promise<Banks> {\n  const environment = plaidEnvironment(set);\n  const configDir = join(home, \".config\", \"personalfinapp\");\n  const dir = dataSetDir(dataDir, set);\n\n  let client: PlaidClient | null = null;\n  let setup: string | null = null;\n\n  try {\n    const keys = await readPlaidKeys(configDir, environment.secretName);\n    client = createPlaidClient({ keys, baseUrl: environment.baseUrl });\n  } catch (err) {\n    if (err instanceof PlaidSetupError) {\n      setup = err.message;\n    } else {\n      throw err;\n    }\n  }\n\n  return createBanks({ client, setup, dir, configDir, itemsFile: environment.itemsFile, slotsFile: environment.slotsFile });\n}"}
```

→

```
OK: wrote 30 lines between the create-app-banks markers; all functions written
```

## Stopped: every marker written
