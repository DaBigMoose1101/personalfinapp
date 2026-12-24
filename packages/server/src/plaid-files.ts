// The only files with secrets: the Plaid keys and the banks' access tokens. Both live in the
// config directory, <home>/.config/personalfinapp, never in the data directory.
import { open } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { z } from "zod";
import type { DataFile } from "./storage.ts";

export type PlaidKeys = { clientId: string; secret: string };

/** Something the user must fix before Plaid can be used. Never carries file contents. */
export class PlaidSetupError extends Error {
  override name = "PlaidSetupError";
}

/** One connected bank and its access token. */
export type PlaidItem = {
  itemId: string;
  accessToken: string;
  institutionId: string | null;
  institution: string;
};

const plaidItemSchema = z.strictObject({
  itemId: z.string().min(1),
  accessToken: z.string().min(1),
  institutionId: z.string().min(1).nullable(),
  institution: z.string().min(1),
});

export const PLAID_ITEMS_FILE: DataFile<PlaidItem[]> = {
  name: "plaid-items.sandbox.json",
  schema: z.array(plaidItemSchema).refine((items) => new Set(items.map((item) => item.itemId)).size === items.length),
  empty: () => [],
};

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
