target: packages/server/src/labeling.ts
markers: change-error, enqueue, label-transactions, propose-rule, set-user-label, approve-rule, reject-rule, remove-rule

## Functions
```ts
  /** An Error with `message`, and the HTTP status to answer with. */
  constructor(status: 400 | 404, message: string) {
    super(message);
    throw new Error("not implemented");
  }
// 
/**
 * Runs `task` after every task queued before it has settled, one at a time, and resolves or
 * rejects exactly as `task` does. A rejected task does not stop later ones: set `queue` to a
 * promise that never rejects (for example result.catch(() => {})).
 */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  throw new Error("not implemented");
}
// 
/**
 * Stores the agent's labels, inside enqueue. Reads readLabelSources(dir). For each item of
 * input.labels, in order: an id no transaction has goes to unknownIds; an id whose effective
 * label (effectiveLabels) has setBy "user" (the user's own label or a rule) goes to
 * keptUserChoice; every other is stored as { category, setBy: "agent" } and counted in
 * `labeled`, even if unchanged. If labeled is 0, writes nothing; else writes LABELS_FILE once,
 * keeping all other stored labels (build it with Object.fromEntries; use Object.hasOwn for
 * lookups). Both lists are in input order. The input was already validated.
 */
export function labelTransactions(
  dir: string,
  input: LabelTransactionsInput,
): Promise<{ labeled: number; keptUserChoice: string[]; unknownIds: string[] }> {
  throw new Error("not implemented");
}
// 
/**
 * Saves a suggested rule, inside enqueue. It changes no category. In this order:
 * - ruleEffect(sources, merchant, category).matching is 0: ChangeError 400 NO_MATCH;
 * - Object.hasOwn(sources.rules, merchant) and that rule has this category: ChangeError 400
 *   RULE_EXISTS;
 * - a waiting proposal (listRuleProposals) has this merchant and category: return its id, write
 *   nothing;
 * - else write a new proposal { kind: "rule", merchant, category } under randomUUID() with
 *   writeRuleProposal, and only then delete every other waiting proposal for that merchant.
 * Resolves to { status: WAITING, proposalId, matchingTransactions: matching,
 * changingTransactions: changing }.
 */
export function proposeRule(
  dir: string,
  input: ProposeRuleInput,
): Promise<{
  status: "waiting for the user's approval";
  proposalId: string;
  matchingTransactions: number;
  changingTransactions: number;
}> {
  throw new Error("not implemented");
}
// 
/**
 * The user's own choice, inside enqueue: stores { category, setBy: "user" } for the transaction
 * in LABELS_FILE, keeping all other labels. An id no transaction has: ChangeError 404
 * NO_TRANSACTION, nothing written.
 */
export function setUserLabel(dir: string, input: SetLabelInput): Promise<void> {
  throw new Error("not implemented");
}
// 
/**
 * Inside enqueue: finds `id` among listRuleProposals(dir) (never builds a path from `id` before
 * that, so "../rules" touches no file); not there: ChangeError 404 NO_PROPOSAL. Else writes
 * RULES_FILE with that merchant's rule added or replaced (Object.fromEntries), then deletes the
 * proposal. labels.json is not touched.
 */
export function approveRule(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// 
/**
 * Inside enqueue: finds `id` among listRuleProposals(dir); not there: ChangeError 404
 * NO_PROPOSAL. Else deletes the proposal and changes nothing else.
 */
export function rejectRule(dir: string, id: string): Promise<void> {
  throw new Error("not implemented");
}
// 
/**
 * Inside enqueue: reads RULES_FILE; if not Object.hasOwn(rules, merchant): ChangeError 404
 * NO_RULE. Else writes the rules without that merchant. Nothing else changes.
 */
export function removeRule(dir: string, merchant: string): Promise<void> {
  throw new Error("not implemented");
}
// ```

## Context
The constants (NO_MATCH, RULE_EXISTS, NO_TRANSACTION, NO_PROPOSAL, NO_RULE, WAITING), ChangeError and `queue` are in this file. The constructor must set this.status = status.
readLabelSources(dir) (packages/server/src/overview.ts) gives { accounts, transactions, labels, rules } as stored. effectiveLabels and ruleEffect(sources, merchant, category): packages/shared/src/labels.ts. storage.ts: readDataFile(dir, RULES_FILE), writeDataFile(dir, LABELS_FILE, value), listRuleProposals(dir) -> { id, proposal }[], writeRuleProposal(dir, id, proposal), deleteRuleProposal(dir, id).
The whole read-then-write of every exported function goes inside enqueue(async () => { ... }). Do not call one enqueued function from inside another.

## Tests
packages/server/src/labeling.test.ts

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

