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
  const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));

  try {
    const port = parsePort(process.env.FINAPP_PORT);
    const dataDir = resolveDataDir(process.env.FINAPP_DATA_DIR, homedir());
    const token = randomBytes(32).toString("hex");
    const server = await startServer({
      port,
      webRoot,
      api: { token, dir: dataSetDir(dataDir, "sample") },
    });

    const handleSignal = async () => {
      await server.close();
      process.exit(0);
    };

    process.once("SIGINT", handleSignal);
    process.once("SIGTERM", handleSignal);

    console.log(`Personal Finance is running at ${server.url}/#token=${token}`);
  } catch (error) {
    if (error instanceof Error) {
      console.error(error.message);
    } else {
      console.error(String(error));
    }
    process.exitCode = 1;
  }
}
// FACTORY:END main

await main();
