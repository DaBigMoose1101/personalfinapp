target: packages/server/src/main.ts
markers: remove-agent-session, main

## Functions
```ts
/**
 * Deletes <dataDir>/AGENT_SESSION_NAME, but only if it still holds `token`, so a later launch's
 * file is kept. Reads it with readDataFile(dataDir, AGENT_SESSION_FILE). A missing, damaged or
 * unreadable file, or a failure to delete, is ignored: never rejects and prints nothing.
 */
async function removeAgentSession(dataDir: string, token: string): Promise<void> {
  throw new Error("not implemented");
}

/**
 * The program behind `npm start`. Reads process.env.FINAPP_PORT with parsePort, then
 * process.env.FINAPP_DATA_DIR with resolveDataDir(value, homedir()). Takes the web root to be
 * packages/web/dist located relative to this file (not the working directory):
 * fileURLToPath(new URL("../../web/dist", import.meta.url)). Makes two different tokens for this
 * launch, each with randomBytes(32).toString("hex"): the dashboard token and the agent token.
 * Starts the server with api: { token, agentToken, dir: dataSetDir(dataDir, "sample") }.
 * Once it is listening, writes { port: server.port, token: agentToken } with
 * writeDataFile(dataDir, AGENT_SESSION_FILE, ...). If that fails, closes the server, prints
 * exactly "Could not write agent-session.json in the data directory" to stderr and sets
 * process.exitCode to 1 (nothing else is printed). Then registers SIGINT and SIGTERM handlers
 * that run removeAgentSession(dataDir, agentToken), close the server and exit with code 0, and
 * only after that prints "Personal Finance is running at <server.url>/#token=<token>" to stdout.
 * The agent token is never printed.
 * Never rejects: on any other failure it prints only the error's message (no stack trace) to
 * stderr and sets process.exitCode to 1.
 */
async function main(): Promise<void> {
  throw new Error("not implemented");
}
```

## Context
Imports and AGENT_SESSION_FILE are at the top of the file. writeDataFile(dir, file, value) writes <dir>/<file.name> atomically with mode 0600, creating directories. readDataFile(dir, file) returns file.empty() if missing and throws if damaged. parsePort, resolveDataDir, startServer (returns { port, url, close() }), dataSetDir(dataDir, "sample"), randomBytes, rm, join, homedir, fileURLToPath.
main worked before; previous body:
```ts
  const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));
  try {
    const port = parsePort(process.env.FINAPP_PORT);
    const dataDir = resolveDataDir(process.env.FINAPP_DATA_DIR, homedir());
    const token = randomBytes(32).toString("hex");
    const server = await startServer({ port, webRoot, api: { token, dir: dataSetDir(dataDir, "sample") } });
    const handleSignal = async () => {
      await server.close();
      process.exit(0);
    };
    process.once("SIGINT", handleSignal);
    process.once("SIGTERM", handleSignal);
    console.log(`Personal Finance is running at ${server.url}/#token=${token}`);
  } catch (error) {
    if (error instanceof Error) console.error(error.message);
    else console.error(String(error));
    process.exitCode = 1;
  }
```

## Tests
packages/server/src/main.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

