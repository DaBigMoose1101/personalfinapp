target: packages/server/src/main.ts
markers: main

## Functions
```ts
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
```

## Context
parsePort and resolveDataDir are in ./config.ts; startServer in ./server.ts takes {port, webRoot, api?: {token, dir}} and returns {url, close(), ...}; dataSetDir(dataDir, "sample") is in ./storage.ts; randomBytes and homedir are imported.

The previous body, to extend as the doc comment says:

```ts
async function main(): Promise<void> {
  const webRoot = fileURLToPath(new URL("../../web/dist", import.meta.url));

  try {
    const port = parsePort(process.env.FINAPP_PORT);
    const server = await startServer({ port, webRoot });

    const handleSignal = async () => {
      await server.close();
      process.exit(0);
    };

    process.once("SIGINT", handleSignal);
    process.once("SIGTERM", handleSignal);

    console.log(`Personal Finance is running at ${server.url}`);
  } catch (error) {
    if (error instanceof Error) {
      console.error(error.message);
    } else {
      console.error(String(error));
    }
    process.exitCode = 1;
  }
}
```

## Tests
packages/server/src/main.test.ts

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. `await main();` at the bottom already exists.
