target: packages/server/src/main.ts
markers: create-app-chat, stop-app

## Functions
```ts
// FACTORY:BEGIN create-app-chat
/**
 * The dashboard's chat: createChat with a start function that calls startClaude({ env:
 * process.env, dataDir, agentDir, ...events }), where agentDir is the repository's agent folder
 * found relative to this file: fileURLToPath(new URL("../../../agent", import.meta.url)).
 * Nothing is started until the first message.
 */
function createAppChat(dataDir: string): Chat {
  throw new Error("not implemented");
}
// FACTORY:END create-app-chat


// FACTORY:BEGIN stop-app
/**
 * Shuts the app down, in order: await removeAgentSession(dataDir, agentToken); await
 * chat.close() (ends Claude's processes); await server.close().
 */
async function stopApp(chat: Chat, server: RunningServer, dataDir: string, agentToken: string): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END stop-app

```

## Context
startClaude and StartOptions: packages/server/src/agent-process.ts. createChat, ChatEvents: packages/server/src/chat.ts. removeAgentSession and main: packages/server/src/main.ts. fileURLToPath is already imported.

## Tests
packages/server/src/main.test.ts and the last test of packages/server/src/agent-restrictions.test.ts.

## Constraints
Use only what the file already imports. No new functions at module level, no new imports, no `any` unless unavoidable. Strict TypeScript with noUncheckedIndexedAccess.
