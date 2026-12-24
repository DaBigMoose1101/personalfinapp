target: packages/server/src/change-api.ts
markers: apply-export-change

## Functions

```ts
// FACTORY:BEGIN apply-export-change
/**
 * The export route. `data` is the parsed JSON body. Resolves to null for any path other than
 * "/api/agent/export-data". Else: exportInput.safeParse(data) fails: invalidReply(error). Then
 * { status: 200, body: JSON.stringify(await saveExport(dir, input)) }. Errors (ChangeError
 * included) are not caught here; applyChange handles them.
 */
async function applyExportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  throw new Error("not implemented");
}
// FACTORY:END apply-export-change
```

## Context
- applyPlanChange and invalidReply in the same file show the pattern.
- exportInput: end of packages/shared/src/agent-inputs.ts. saveExport(dir, input): packages/server/src/exports.ts. Both are already imported.

## Tests
packages/server/src/exports-http.test.ts, describe "POST /api/agent/export-data"; packages/server/src/changes-http.test.ts must keep passing (return null for other paths).

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
