target: packages/server/src/change-api.ts
markers: apply-import-change

## Functions

```ts
/**
 * The two import routes. `data` is the parsed JSON body. Resolves to null for any other path.
 * Else the path's schema safeParse fails: return invalidReply(result.error). Then:
 *     /api/import/save    saveImportInput    saveImport(dir, result.data)
 *     /api/import/remove  removeImportInput  removeImport(dir, result.data.importId)
 * Success is { status: 200, body: JSON.stringify(await readOverview(dir)) }. Errors (ChangeError
 * included) are not caught here; applyChange handles them.
 */
async function applyImportChange(dir: string, path: string, data: unknown): Promise<ChangeReply | null> {
  throw new Error("not implemented");
}
```

## Context

applyExportChange and applyDebtChange just above the stub show the pattern. invalidReply(error), readOverview(dir), saveImport, removeImport, saveImportInput and removeImportInput are already imported or declared in the file.

## Tests

packages/server/src/import-http.test.ts: describe block 'save and remove'.

## Constraints

Use only what the target file already imports and declares, plus the other functions listed. No new functions, classes or imports (local arrow functions inside a body are fine). Never `any` or `@ts-ignore`. Inputs are never changed. Strict TypeScript with noUncheckedIndexedAccess.
