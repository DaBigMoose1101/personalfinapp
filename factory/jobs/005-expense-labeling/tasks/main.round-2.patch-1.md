target: packages/server/src/main.ts
markers: main

## Functions (current code)
```ts
/**
 * The program behind `npm start`. Reads process.env.FINAPP_PORT with parsePort, then
 * process.env.FINAPP_DATA_DIR with resolveDataDir(value, homedir()), then
 * process.env.FINAPP_LOOKUP_URL with parseLookupUrl; if that gives a URL, api also gets
 * search: createSearch(url), else no search (lookup is off). Nothing is sent at startup. Takes the web root to be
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
  try {
    const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));
    const port = parsePort(process.env.FINAPP_PORT);
    const dataDir = resolveDataDir(process.env.FINAPP_DATA_DIR, homedir());
    const lookupUrl = parseLookupUrl(process.env.FINAPP_LOOKUP_URL);

    const token = randomBytes(32).toString("hex");
    const agentToken = randomBytes(32).toString("hex");

    const apiConfig = {
      token,
      agentToken,
      dir: dataSetDir(dataDir, "sample"),
    };

    if (lookupUrl) {
      apiConfig.search = createSearch(lookupUrl);
    }

    const server = await startServer({
      port,
      webRoot,
      api: apiConfig,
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
      await removeAgentSession(dataDir, agentToken);
      await server.close();
      process.exit(0);
    };

    process.once("SIGINT", handleSignal);
    process.once("SIGTERM", handleSignal);

    console.log(`Personal Finance is running at ${server.url}/#token=${token}`);
  } catch (error) {
    if (error instanceof Error) {
      process.stderr.write(error.message + "\n");
    } else {
      process.stderr.write(String(error) + "\n");
    }
    process.exitCode = 1;
  }
}
```

## Failure
tsc: Property 'search' does not exist on type '{ token: string; agentToken: string; dir: string; }' at `apiConfig.search = ...`.

## Fixes
1. Remove apiConfig and the if. Pass directly to startServer: api: { token, agentToken, dir: dataSetDir(dataDir, "sample"), search: lookupUrl ? createSearch(lookupUrl) : undefined }. Change nothing else.

## Context
ApiOptions.search is optional (packages/server/src/server.ts).

## Tests
packages/server/src/main.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions. Keep each signature exactly.
