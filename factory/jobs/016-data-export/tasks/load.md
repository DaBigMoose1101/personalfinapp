target: packages/web/src/load.ts
markers: load-export

## Functions

```ts
// FACTORY:BEGIN load-export
/**
 * Requests "/api/export?dataSet=<dataSet>&format=<format>" once with fetch (GET) and the header
 * Authorization: "Bearer <token>"; the token is never in the URL. Like loadOverview: status 200:
 * { status: "loaded", blob: await response.blob() }; 401: { status: "locked" }; any other status:
 * { status: "error", message: the reply's text }; fetch or reading the reply failing:
 * { status: "error", message: NOT_RUNNING }. Never rejects.
 */
export async function loadExport(token: string, dataSet: ExportDataSet, format: ExportFormat): Promise<ExportResult> {
  throw new Error("not implemented");
}
// FACTORY:END load-export
```

## Context
- loadOverview in the same file is the pattern. NOT_RUNNING and ExportResult are defined there.

## Tests
packages/web/src/export.test.tsx, describe "loadExport".

## Constraints
- Replace only the bodies of the marked functions. Keep signatures and doc comments. No new top-level functions, no new imports (those needed are already there). Inner arrow functions are fine.
- TypeScript strict with noUncheckedIndexedAccess and erasableSyntaxOnly. ESM.
- Use new URLSearchParams or a template string; dataSet and format are fixed safe values. fetch's init is { headers: { Authorization: `Bearer ${token}` } } only.
