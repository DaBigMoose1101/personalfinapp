target: packages/server/src/agent-process.ts
markers: guard-input

## Failing function (current code)
```ts
// FACTORY:BEGIN guard-input
/**
 * The user's text as it is safe to give an agent, which otherwise acts on some of it itself:
 * 1. A program may attach a file for "@<path>". So a space is inserted after every "@" that is not
 *    directly preceded by an ASCII letter or digit (judged on the original text):
 *    text.replace(/(?<![A-Za-z0-9])@/g, "@ "). "a@b.com" stays; "@x" becomes "@ x",
 *    "@@x" becomes "@ @ x", '@"x"' becomes '@ "x"'.
 * 2. A program runs some messages as commands, even after leading whitespace: `commandPrefixes`
 *    (the profile's) says how they start. So if the result of 1, after trimStart(), starts with one
 *    of them, return "Message: " + result.
 */
export function guardInput(text: string, commandPrefixes: readonly string[]): string {
  let result = text.replace(/(?<![A-Za-z0-9])@/g, "@ ");
  if (result.trimStart().startsWith("/")) {
    result = "Message: " + result;
  }
  return result;
}
// FACTORY:END guard-input
```

## Diagnosis and fixes
Tests: guardInput("$about", ["/","$"]) must give "Message: $about". The body only checks "/". 1. Test whether result.trimStart() starts with any entry of commandPrefixes.

## Context
Do not read any file; everything needed is here. All names used are already imported.


## Tests
/home/porter/personalfinapp/.worktrees/020-more-chat-agents/packages/server/src/agent-process.test.ts

## Constraints
Keep the signature and doc comment. Change only what is listed. No new top-level functions.
