// The file of connected inboxes in ~/.config/personalfinapp, mode 0600. It holds app passwords.
import { EMAIL_PROVIDERS, type EmailProviderId } from "@finapp/shared/email";
import { z } from "zod";
import { MAX_INBOXES, type MailAccount } from "./mail-source.ts";
import { checkPrivateFile, PlaidSetupError } from "./plaid-files.ts";
import { readDataFile, type DataFile } from "./storage.ts";

const storedInbox = z.strictObject({
  id: z.uuid(),
  provider: z.enum(EMAIL_PROVIDERS.map((p) => p.id) as [EmailProviderId, ...EmailProviderId[]]),
  address: z.string().min(3).max(254),
  password: z.string().min(1).max(200),
});

const unique = (values: string[]) => new Set(values).size === values.length;

/** At most 5, with unique ids and unique provider plus lowercase address. */
export function emailInboxesFile(name: string): DataFile<MailAccount[]> {
  return {
    name,
    schema: z
      .array(storedInbox)
      .max(MAX_INBOXES)
      .refine((list) => unique(list.map((i) => i.id)))
      .refine((list) => unique(list.map((i) => `${i.provider} ${i.address.toLowerCase()}`))),
    empty: () => [],
  };
}

export function emailInboxesFileName(set: "sandbox" | "production"): string {
  return `email-inboxes.${set}.json`;
}

// FACTORY:BEGIN load-email-inboxes
/**
 * Reads the inboxes of <configDir>/<fileName>. A missing file: { inboxes: [], setup: null }.
 * In order: await checkPrivateFile(configDir, fileName), then readDataFile(configDir,
 * emailInboxesFile(fileName)). Writes nothing, creates nothing, never rejects:
 * - checkPrivateFile throws PlaidSetupError (others can read the file, or it can't be looked
 *   at): { inboxes: [], setup: that error's message };
 * - any failure of the read (damaged, unreadable): { inboxes: [], setup:
 *   `~/.config/personalfinapp/<fileName> is damaged or unreadable. Fix or delete it, then restart the app.` }
 *   (a fixed message: nothing from the file or the error).
 */
export async function loadEmailInboxes(
  configDir: string,
  fileName: string,
): Promise<{ inboxes: MailAccount[]; setup: string | null }> {
  try {
    await checkPrivateFile(configDir, fileName);
  } catch (error: unknown) {
    if (error instanceof PlaidSetupError) {
      return { inboxes: [], setup: error.message };
    }
    throw error;
  }

  try {
    const inboxes = await readDataFile(configDir, emailInboxesFile(fileName));
    return { inboxes, setup: null };
  } catch {
    return {
      inboxes: [],
      setup: `~/.config/personalfinapp/${fileName} is damaged or unreadable. Fix or delete it, then restart the app.`,
    };
  }
}
// FACTORY:END load-email-inboxes
