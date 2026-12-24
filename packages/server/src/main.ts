import { randomBytes } from "node:crypto";
import { rm } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { AGENT_SESSION_NAME, agentSessionSchema, type AgentSession } from "@finapp/shared/agent-session";
import { startClaude } from "./agent-process.ts";
import { createBanks, type Banks } from "./banks.ts";
import { createChat, type Chat } from "./chat.ts";
import { parseDataSet, parsePort, resolveDataDir } from "./config.ts";
import { createPlaidClient, type PlaidClient } from "./plaid-client.ts";
import { PlaidSetupError, readPlaidKeys } from "./plaid-files.ts";
import { startServer, type RunningServer } from "./server.ts";
import { dataSetDir, readDataFile, writeDataFile, type DataFile } from "./storage.ts";

/** <dataDir>/agent-session.json: how the MCP server finds this launch. null if there is none. */
const AGENT_SESSION_FILE: DataFile<AgentSession | null> = {
  name: AGENT_SESSION_NAME,
  schema: agentSessionSchema,
  empty: () => null,
};

/**
 * Deletes <dataDir>/AGENT_SESSION_NAME, but only if it still holds `token`, so a later launch's
 * file is kept. Reads it with readDataFile(dataDir, AGENT_SESSION_FILE). A missing, damaged or
 * unreadable file, or a failure to delete, is ignored: never rejects and prints nothing.
 */
async function removeAgentSession(dataDir: string, token: string): Promise<void> {
  try {
    const session = await readDataFile(dataDir, AGENT_SESSION_FILE);
    if (session && session.token === token) {
      await rm(join(dataDir, AGENT_SESSION_NAME));
    }
  } catch {
    // missing, damaged, unreadable, or delete failure: ignore silently
  }
}

/**
 * The dashboard's chat: createChat with a start function that calls startClaude({ env:
 * process.env, dataDir, agentDir, ...events }), where agentDir is the repository's agent folder
 * found relative to this file: fileURLToPath(new URL("../../../agent", import.meta.url)).
 * Nothing is started until the first message.
 */
function createAppChat(dataDir: string): Chat {
  const agentDir = fileURLToPath(new URL("../../../agent", import.meta.url));
  return createChat(async (events) =>
    startClaude({ env: process.env, dataDir, agentDir, ...events }),
  );
}

// FACTORY:BEGIN create-app-banks
/**
 * The banks of sandbox mode. configDir = join(home, ".config", "personalfinapp"), dir =
 * dataSetDir(dataDir, "sandbox"). Reads the keys with readPlaidKeys(configDir): success gives
 * client = createPlaidClient({ keys }) and setup null; a PlaidSetupError gives client null and
 * setup = its message (any other error rejects). Returns createBanks({ client, setup, dir,
 * configDir }). Never passes baseUrl.
 */
async function createAppBanks(dataDir: string, home: string): Promise<Banks> {
  const configDir = join(home, ".config", "personalfinapp");
  const dir = dataSetDir(dataDir, "sandbox");

  let client: PlaidClient | null = null;
  let setup: string | null = null;

  try {
    const keys = await readPlaidKeys(configDir);
    client = createPlaidClient({ keys });
  } catch (err) {
    if (err instanceof PlaidSetupError) {
      setup = err.message;
    } else {
      throw err;
    }
  }

  return createBanks({ client, setup, dir, configDir });
}
// FACTORY:END create-app-banks

/**
 * Shuts the app down, in order: await removeAgentSession(dataDir, agentToken); await
 * chat.close() (ends Claude's processes); await banks?.close(); await server.close().
 */
async function stopApp(
  chat: Chat,
  banks: Banks | undefined,
  server: RunningServer,
  dataDir: string,
  agentToken: string,
): Promise<void> {
  await removeAgentSession(dataDir, agentToken);
  await chat.close();
  await banks?.close();
  await server.close();
}

/**
 * The program behind `npm start`. Reads process.env.FINAPP_PORT with parsePort, then
 * process.env.FINAPP_DATA_DIR with resolveDataDir(value, homedir()), then process.env.FINAPP_DATA_SET
 * with parseDataSet. In sandbox mode the banks are createAppBanks(dataDir, homedir()); in sample
 * mode there are none and no Plaid file is read. After printing the address, sync({ refresh: false })
 * is started if the banks need no setup. Takes the web root to be
 * packages/web/dist located relative to this file (not the working directory):
 * fileURLToPath(new URL("../../web/dist", import.meta.url)). Makes two different tokens for this
 * launch, each with randomBytes(32).toString("hex"): the dashboard token and the agent token.
 * Starts the server with api: { token, agentToken, dir: dataSetDir(dataDir, dataSet), chat, banks },
 * where chat is createAppChat(dataDir). It starts Claude only when a message is sent.
 * Once it is listening, writes { port: server.port, token: agentToken } with
 * writeDataFile(dataDir, AGENT_SESSION_FILE, ...). If that fails, closes the server, prints
 * exactly "Could not write agent-session.json in the data directory" to stderr and sets
 * process.exitCode to 1 (nothing else is printed). Then registers SIGINT and SIGTERM handlers
 * that run stopApp (agent file, then chat, then server) and exit with code 0, and
 * only after that prints "Personal Finance is running at <server.url>/#token=<token>" to stdout.
 * The agent token is never printed.
 * Never rejects: on any other failure it prints only the error's message (no stack trace) to
 * stderr and sets process.exitCode to 1.
 */
async function main(): Promise<void> {
  try {
    const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));
    const port = parsePort(process.env.FINAPP_PORT);
    const dataDir = resolveDataDir(process.env.FINAPP_DATA_DIR, homedir());
    const dataSet = parseDataSet(process.env.FINAPP_DATA_SET);
    const token = randomBytes(32).toString("hex");
    const agentToken = randomBytes(32).toString("hex");

    const chat = createAppChat(dataDir);
    const banks = dataSet === "sandbox" ? await createAppBanks(dataDir, homedir()) : undefined;

    const server = await startServer({
      port,
      webRoot,
      api: { token, agentToken, dir: dataSetDir(dataDir, dataSet), chat, banks },
    });

    try {
      await writeDataFile(dataDir, AGENT_SESSION_FILE, { port: server.port, token: agentToken });
    } catch {
      await server.close();
      process.stderr.write("Could not write agent-session.json in the data directory\n");
      process.exitCode = 1;
      return;
    }

    const handleSignal = async () => {
      await stopApp(chat, banks, server, dataDir, agentToken);
      process.exit(0);
    };

    process.once("SIGINT", handleSignal);
    process.once("SIGTERM", handleSignal);

    console.log(`Personal Finance is running at ${server.url}/#token=${token}`);

    if (banks && banks.state().setup === null) banks.sync({ refresh: false });
  } catch (error) {
    if (error instanceof Error) {
      process.stderr.write(error.message + "\n");
    } else {
      process.stderr.write(String(error) + "\n");
    }
    process.exitCode = 1;
  }
}

await main();
