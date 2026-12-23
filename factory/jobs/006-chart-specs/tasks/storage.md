target: packages/server/src/storage.ts
markers: list-chart-ids, list-charts, write-chart, delete-chart

## Functions

### list-chart-ids

```ts
/**
 * The ids of the saved charts in data set directory `dir`, sorted: every entry of <dir>/charts
 * named <id>.json where <id> matches PROPOSAL_ID (a lowercase UUID). Exactly the rules of
 * listProposalIds: other names and directories are ignored, files are not opened, a missing
 * directory gives [], other file system errors pass through.
 */
export async function listChartIds(dir: string): Promise<string[]> {
  throw new Error("not implemented");
}
```

### list-charts

```ts
/**
 * The saved charts, in listChartIds order. Each charts/<id>.json is read with readDataFile and
 * a DataFile named "charts/<id>.json" whose schema is chartSpecSchema.nullable() and whose
 * empty() gives null, so a file that disappears after the listing is skipped and a damaged one
 * rejects with DataFileError. Like listRuleProposals.
 */
export async function listCharts(dir: string): Promise<{ id: string; spec: ChartSpec }[]> {
  throw new Error("not implemented");
}
```

### write-chart

```ts
/**
 * Writes <dir>/charts/<id>.json with writeDataFile (name "charts/<id>.json", schema
 * chartSpecSchema). If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad chart id")
 * before touching the disk.
 */
export async function writeChart(dir: string, id: string, spec: ChartSpec): Promise<void> {
  throw new Error("not implemented");
}
```

### delete-chart

```ts
/**
 * Removes <dir>/charts/<id>.json. A missing file is fine; other file system errors pass
 * through. If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad chart id") before
 * touching the disk.
 */
export async function deleteChart(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
```

## Context

Read listProposalIds, listRuleProposals, writeRuleProposal and deleteRuleProposal in the target file (near line 340 onward): these four do the same for the `charts` directory. `PROPOSAL_ID`, `DataFile`, `readDataFile`, `writeDataFile`, `join`, `readdir`, `rm`, `chartSpecSchema` and type `ChartSpec` are in the file.

## Tests

packages/server/src/chart-storage.test.ts

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

