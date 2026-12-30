// Builds the email part of one data set for the running app.
import { join } from "node:path";
import { emailInboxesFileName } from "./email-files.ts";
import { createEmail, type Email } from "./email.ts";
import { createImapSource } from "./imap-source.ts";
import { readDataSet } from "./overview.ts";
import { createSampleSource } from "./sample-mail.ts";
import { dataSetDir, type DataSet } from "./storage.ts";

// FACTORY:BEGIN newest-transaction-date
/**
 * The largest `date` of the stored transactions of the data set directory `dir`
 * ((await readDataSet(dir)).transactions), or null when there are none or reading fails.
 */
export async function newestTransactionDate(dir: string): Promise<string | null> {
  throw new Error("not implemented");
}
// FACTORY:END newest-transaction-date

// FACTORY:BEGIN create-app-email
/**
 * configDir = join(home, ".config", "personalfinapp"). "sample": createEmail({ source:
 * createSampleSource(() => newestTransactionDate(dataSetDir(dataDir, "sample"))), sample: true,
 * configDir, fileName: emailInboxesFileName("sandbox") }) (the name is never used in sample
 * mode). Otherwise createEmail({ source: createImapSource() (NO argument: the real hosts),
 * sample: false, configDir, fileName: emailInboxesFileName(set) }). Contacts nothing.
 */
export async function createAppEmail(dataDir: string, home: string, set: DataSet): Promise<Email> {
  throw new Error("not implemented");
}
// FACTORY:END create-app-email
