target: packages/server/src/storage.ts
markers: list-proposal-ids, list-rule-proposals, write-rule-proposal, delete-rule-proposal

## Functions
```ts
/**
 * The ids of the waiting proposals in data set directory `dir`, sorted: every entry of
 * <dir>/proposals named <id>.json where <id> matches PROPOSAL_ID. Every other name is ignored,
 * and so are directories (read the entries with withFileTypes). Files are not opened, so damaged
 * ones are listed too. A missing proposals directory (code "ENOENT") resolves to []; other file
 * system errors pass through.
 */
export async function listProposalIds(dir: string): Promise<string[]> {
  throw new Error("not implemented");
}
// 
/**
 * The waiting rule proposals, in listProposalIds order (sorted by id). Each file
 * proposals/<id>.json is read with readDataFile and a DataFile whose name is
 * "proposals/<id>.json", whose schema is ruleProposalSchema (or ruleProposalSchema.nullable())
 * and whose empty() gives null. So a file that disappears after the listing gives null and is
 * skipped, and a damaged one rejects with DataFileError like other data files. Other errors pass
 * through.
 */
export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {
  throw new Error("not implemented");
}
// 
/**
 * Writes <dir>/proposals/<id>.json with writeDataFile (name "proposals/<id>.json", schema
 * ruleProposalSchema), which validates, creates directories and writes atomically. If `id` does
 * not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before touching the disk.
 */
export async function writeRuleProposal(dir: string, id: string, proposal: RuleProposal): Promise<void> {
  throw new Error("not implemented");
}
// 
/**
 * Removes <dir>/proposals/<id>.json. A missing file is fine; other file system errors pass
 * through. If `id` does not match PROPOSAL_ID, rejects with RangeError("Bad proposal id") before
 * touching the disk.
 */
export async function deleteRuleProposal(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// ```

## Context
In this same file: PROPOSAL_ID, DataFile<T>, readDataFile, writeDataFile, listTransactionMonths (same directory-listing style). ruleProposalSchema and RuleProposal are imported. rm, readdir, join are imported.

## Tests
packages/server/src/proposals.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.
Sort ids with the default .sort().
