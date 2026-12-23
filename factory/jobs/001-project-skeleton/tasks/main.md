target: packages/server/src/main.ts
markers: main

## Functions

```ts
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
```

## Context

Already imported: fileURLToPath (node:url), parsePort (packages/server/src/config.ts), startServer (packages/server/src/server.ts; returns RunningServer with url and close()). The file already ends with `await main();`.

## Tests

packages/server/src/main.test.ts (runs the file as a process)

## Constraints

- No new imports.
- webRoot: fileURLToPath(new URL("../../web/dist", import.meta.url)).
- Output exactly the message plus newline (console.log / console.error). `catch` gives `unknown`: print error.message if it is an Error, else String(error).
- Use process.once for the signals; the handler awaits server.close() then calls process.exit(0).
- Read the env var as process.env.FINAPP_PORT.
