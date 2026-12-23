import { fileURLToPath } from "node:url";
import { parsePort } from "./config.ts";
import { startServer } from "./server.ts";

// FACTORY:BEGIN main
/**
 * The program behind `npm start`. Reads process.env.FINAPP_PORT with parsePort, takes
 * the web root to be packages/web/dist located relative to this file (not the working
 * directory), and starts the server. Registers SIGINT and SIGTERM handlers that close
 * the server and then exit with code 0, and only after that prints
 * "Personal Finance is running at <url>" to stdout.
 * Never rejects: on failure it prints only the error's message (no stack trace) to
 * stderr and sets process.exitCode to 1.
 */
async function main(): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END main

await main();
