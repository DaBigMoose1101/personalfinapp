target: packages/server/src/storage.ts
markers: list-proposals, list-rule-proposals

## Functions

```ts
// FACTORY:BEGIN list-proposals
/**
 * Every waiting proposal of any kind, in listProposalIds order (sorted by id). Each file
 * proposals/<id>.json is read with readDataFile and a DataFile whose name is
 * "proposals/<id>.json", whose schema is proposalSchema.nullable() and whose empty() gives null.
 * So a file that disappears after the listing gives null and is skipped, and a damaged one
 * rejects with DataFileError like other data files. Other errors pass through.
 */
export async function listProposals(dir: string): Promise<{ id: string; proposal: Proposal }[]> {
  throw new Error("not implemented");
}
// FACTORY:END list-proposals

// FACTORY:BEGIN list-rule-proposals
/**
 * The waiting rule proposals: the entries of listProposals(dir) whose proposal.kind is "rule", in
 * the same order. Errors pass through (so any damaged proposal file rejects).
 */
export async function listRuleProposals(dir: string): Promise<{ id: string; proposal: RuleProposal }[]> {
  throw new Error("not implemented");
}
// FACTORY:END list-rule-proposals
```

## Context

- listProposalIds, readDataFile, DataFile are in the same file; proposalSchema, Proposal, RuleProposal are already imported.
- listCharts, lower in the same file, has the same shape as listProposals.

## Tests

packages/server/src/proposals.test.ts

## Constraints

Only the imports already in the file. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
