// The stdio MCP server that agents start. Only protocol messages may go to stdout.
import { homedir } from "node:os";
import { resolveDataDir } from "@finapp/shared/data-dir";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createMcpServer } from "./server.ts";

// FACTORY:BEGIN mcp-main
/**
 * Resolves the data directory with resolveDataDir(process.env.FINAPP_DATA_DIR, homedir()) and
 * connects createMcpServer(dataDir) to a new StdioServerTransport. Writes nothing to stdout
 * itself. Starts even if the app isn't running. Never rejects: on failure (such as a relative
 * FINAPP_DATA_DIR) prints only the error's message to stderr with console.error and sets
 * process.exitCode to 1.
 */
async function main(): Promise<void> {
  try {
    const dataDir = resolveDataDir(process.env.FINAPP_DATA_DIR, homedir());
    const server = createMcpServer(dataDir);
    await server.connect(new StdioServerTransport());
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
// FACTORY:END mcp-main

await main();
