target: packages/mcp/src/main.ts
markers: mcp-main

## Functions
```ts
/**
 * Resolves the data directory with resolveDataDir(process.env.FINAPP_DATA_DIR, homedir()) and
 * connects createMcpServer(dataDir) to a new StdioServerTransport. Writes nothing to stdout
 * itself. Starts even if the app isn't running. Never rejects: on failure (such as a relative
 * FINAPP_DATA_DIR) prints only the error's message to stderr with console.error and sets
 * process.exitCode to 1.
 */
async function main(): Promise<void> {
  throw new Error("not implemented");
}
```

## Context
Imports are at the top: homedir, resolveDataDir(value, home) (throws RangeError), StdioServerTransport, createMcpServer(dataDir). Connect with `await server.connect(new StdioServerTransport())`. Never use console.log.

## Tests
packages/mcp/src/main.test.ts

## Constraints
TypeScript, erasable syntax only, strict, noUncheckedIndexedAccess. Add no imports, no new functions or classes, no exports; keep each signature and doc comment exactly. Arrow callbacks inside a body are fine.

