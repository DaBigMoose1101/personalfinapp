// The program behind `npm run sample-data`.
import { homedir } from "node:os";
import { resolveDataDir } from "./config.ts";
import { localDate, writeSampleData } from "./sample.ts";
import { dataSetDir } from "./storage.ts";

// FACTORY:BEGIN sample-data-main
/**
 * Writes the sample set for today's local date into the directory named by
 * resolveDataDir(process.env.FINAPP_DATA_DIR, homedir()), then prints
 * "Wrote <n> sample transactions to <dir>" to stdout, where <dir> is
 * dataSetDir(dataDir, "sample").
 * Never rejects: on failure it prints only the error's message (no stack trace) to stderr
 * and sets process.exitCode to 1.
 */
async function main(): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END sample-data-main

await main();
