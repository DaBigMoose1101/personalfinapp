// Builds the email part of one data set for the running app.
import { join } from "node:path";
import { emailInboxesFileName } from "./email-files.ts";
import { createEmail, type Email } from "./email.ts";
import { createImapSource } from "./imap-source.ts";
import { readBankSources } from "./overview.ts";
import { createSampleSource } from "./sample-mail.ts";
import { dataSetDir, type DataSet } from "./storage.ts";

/**
 * The largest `date` of the stored transactions of the data set directory `dir`
 * ((await readBankSources(dir)).transactions), or null when there are none or reading fails.
 */
export async function newestTransactionDate(dir: string): Promise<string | null> {
  try {
    const data = await readBankSources(dir);
    if (data.transactions.length === 0) {
      return null;
    }
    const dates = data.transactions.map((t) => t.date);
    return dates.sort().at(-1) ?? null;
  } catch {
    return null;
  }
}

/**
 * configDir = join(home, ".config", "personalfinapp"). "sample": createEmail({ source:
 * createSampleSource(() => newestTransactionDate(dataSetDir(dataDir, "sample"))), sample: true,
 * configDir, fileName: emailInboxesFileName("sandbox") }) (the name is never used in sample
 * mode). Otherwise createEmail({ source: createImapSource() (NO argument: the real hosts),
 * sample: false, configDir, fileName: emailInboxesFileName(set) }). Contacts nothing.
 */
export async function createAppEmail(dataDir: string, home: string, set: DataSet): Promise<Email> {
  const configDir = join(home, ".config", "personalfinapp");

  if (set === "sample") {
    return createEmail({
      source: createSampleSource(() => newestTransactionDate(dataSetDir(dataDir, "sample"))),
      sample: true,
      configDir,
      fileName: emailInboxesFileName("sandbox"),
    });
  }

  return createEmail({
    source: createImapSource(),
    sample: false,
    configDir,
    fileName: emailInboxesFileName(set),
  });
}
