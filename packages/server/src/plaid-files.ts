// The only files with secrets: the Plaid keys and the banks' access tokens. Both live in the
// config directory, <home>/.config/personalfinapp, never in the data directory.
import { open, stat } from "node:fs/promises";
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

const plaidItemsSchema = z
  .array(plaidItemSchema)
  .refine((items) => new Set(items.map((item) => item.itemId)).size === items.length);

/** The items file of one Plaid set (plaid-environment.ts has the names). */
export const plaidItemsFile = (name: string): DataFile<PlaidItem[]> => ({
  name,
  schema: plaidItemsSchema,
  empty: () => [],
});

/** One of Plaid's permanent connection slots that was used. Holds no token. */
export type PlaidSlot = { usedAt: string; institution: string };

const plaidSlotsSchema = z.array(z.strictObject({ usedAt: z.iso.datetime(), institution: z.string().min(1) }));

/** The record of used slots. It is only ever appended to. */
export const plaidSlotsFile = (name: string): DataFile<PlaidSlot[]> => ({
  name,
  schema: plaidSlotsSchema,
  empty: () => [],
});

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
        `Add PLAID_CLIENT_ID and ${secretName} to ~/.config/personalfinapp/.env, then restart the app.`,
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
    const secret = (parsed[secretName] ?? "").trim();

    if (!clientId || !secret) {
      throw new PlaidSetupError(
        `Add PLAID_CLIENT_ID and ${secretName} to ~/.config/personalfinapp/.env, then restart the app.`,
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
  const path = join(configDir, name);
  let mode: number;
  try {
    mode = (await stat(path)).mode;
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
  if ((mode & 0o077) !== 0) {
    throw new PlaidSetupError(
      `Other users can read ~/.config/personalfinapp/${name}. Run chmod 600 on it, then restart the app.`,
    );
  }
}
// FACTORY:END check-private-file
