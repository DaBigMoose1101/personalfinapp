target: packages/server/src/agent-profiles.ts
markers: gemini-files

## Failing function (current code)
```ts
// FACTORY:BEGIN gemini-files
/**
 * The files of Gemini's private folder, exactly these four:
 * - "home/.gemini/settings.json": JSON.stringify(GEMINI_SETTINGS)
 * - "home/.gemini/AGENTS.md": `instructions`, unchanged
 * - "home/policy.toml": geminiPolicy()
 * - "work/.gemini/.env": "" (empty). Gemini CLI looks for .gemini/.env in the working directory and
 *   then in every folder above it, the shared temporary directory included, and stops at the first;
 *   ignoreLocalEnv does not prevent it. Such a file could redirect the model's address.
 */
function geminiFiles(instructions: string): PrivateFile[] {
  return [
    { path: "home/.gemini/settings.json", content: JSON.stringify(GEMINI_SETTINGS) },
    { path: "home/.gemini/AGENTS.md", content: instructions },
    { path: "home/policy.toml", content: geminiPolicy() },
  ];
}
// FACTORY:END gemini-files
```

## Diagnosis and fixes
The doc comment now asks for a fourth file. 1. Add { path: "work/.gemini/.env", content: "" }.

## Context
Do not read any file.

## Tests
packages/server/src/agent-profiles.test.ts

## Constraints
Change nothing else.
