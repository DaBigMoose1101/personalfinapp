import { randomBytes } from "node:crypto";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { parsePort, resolveDataDir } from "./config.ts";
import { startServer } from "./server.ts";
import { dataSetDir } from "./storage.ts";

// FACTORY:BEGIN main
/**
 * The program behind `npm start`. Reads process.env.FINAPP_PORT with parsePort, then
 * process.env.FINAPP_DATA_DIR with resolveDataDir(value, homedir()). Takes the web root to be
 * packages/web/dist located relative to this file (not the working directory):
 * fileURLToPath(new URL("../../web/dist", import.meta.url)). Makes a token for this launch with
 * randomBytes(32).toString("hex") and starts the server with
 * api: { token, dir: dataSetDir(dataDir, "sample") }. Neither reads nor creates the data
 * directory. Registers SIGINT and SIGTERM handlers that close the server and then exit with
 * code 0, and only after that prints
 * "Personal Finance is running at <server.url>/#token=<token>" to stdout.
 * Never rejects: on failure it prints only the error's message (no stack trace) to
 * stderr and sets process.exitCode to 1.
 */
async function main(): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END main

await main();
