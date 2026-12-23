// Every change to labels, rules and proposals. All of them run through one queue.
import { randomUUID } from "node:crypto";
import type { LabelTransactionsInput, ProposeRuleInput, SetLabelInput } from "@finapp/shared/agent-inputs";
import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "@finapp/shared/categories";
import { effectiveLabels, ruleEffect } from "@finapp/shared/labels";
import type { Category, Label } from "@finapp/shared/schemas";
import { readLabelSources } from "./overview.ts";
import {
  CATEGORIES_FILE,
  deleteRuleProposal,
  LABELS_FILE,
  listRuleProposals,
  readDataFile,
  RULES_FILE,
  writeDataFile,
  writeRuleProposal,
} from "./storage.ts";

const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
const RULE_EXISTS = "That rule already exists.";
const NO_TRANSACTION = "That transaction no longer exists.";
const NO_PROPOSAL = "That suggestion is no longer waiting.";
const NO_RULE = "That rule no longer exists.";
const NO_CATEGORY = "No category has that name. Copy it exactly from get_categories.";
const BAD_NAME = "A category needs 1 to 40 characters with a letter or number, and can't reuse a built-in name.";
const CATEGORY_EXISTS = "You already have that category.";
const TOO_MANY = "You already have 50 categories, which is the most allowed.";
const WAITING = "waiting for the user's approval";

/** An expected failure. Nothing has been written when it is thrown. */
export class ChangeError extends Error {
  override name = "ChangeError";
  readonly status: 400 | 404;

// FACTORY:BEGIN change-error
/** An Error with `message`, and the HTTP status to answer with. */
constructor(status: 400 | 404, message: string) {
  super(message);
  this.status = status;
}
// FACTORY:END change-error
}

/** Settles when the last queued change has finished; never rejects. */
let queue: Promise<unknown> = Promise.resolve();

// FACTORY:BEGIN enqueue
/**
 * Runs `task` after every task queued before it has settled, one at a time, and resolves or
 * rejects exactly as `task` does. A rejected task does not stop later ones: set `queue` to a
 * promise that never rejects (for example result.catch(() => {})).
 */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task);
  queue = result.catch(() => {});
  return result;
}
// FACTORY:END enqueue

// FACTORY:BEGIN label-transactions
/**
 * Stores the agent's labels, inside enqueue. First: if any item's category is neither in
 * CATEGORIES nor in the stored CATEGORIES_FILE, throws ChangeError 400 NO_CATEGORY and writes
 * nothing. Then reads readLabelSources(dir). For each item of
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
  return enqueue(async () => {
    // First: validate all categories
    const customCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);
    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];

    for (const item of input.labels) {
      if (!allCategories.includes(item.category)) {
        throw new ChangeError(400, NO_CATEGORY);
      }
    }

    const sources = await readLabelSources(dir);
    const effective = effectiveLabels(sources);
    const txIds = new Set(sources.transactions.map((tx) => tx.id));

    const unknownIds: string[] = [];
    const keptUserChoice: string[] = [];
    let labeled = 0;
    const updates: [string, Label][] = [];

    for (const item of input.labels) {
      const { transactionId, category } = item;

      if (!txIds.has(transactionId)) {
        unknownIds.push(transactionId);
      } else if (Object.hasOwn(effective, transactionId) && effective[transactionId]!.setBy === "user") {
        keptUserChoice.push(transactionId);
      } else {
        labeled++;
        updates.push([transactionId, { category, setBy: "agent" }]);
      }
    }

    if (labeled === 0) {
      return { labeled: 0, keptUserChoice, unknownIds };
    }

    const newLabels: Record<string, Label> = Object.fromEntries([
      ...Object.entries(sources.labels),
      ...updates,
    ]);

    await writeDataFile(dir, LABELS_FILE, newLabels);

    return { labeled, keptUserChoice, unknownIds };
  });
}
// FACTORY:END label-transactions

// FACTORY:BEGIN propose-rule
/**
 * Saves a suggested rule, inside enqueue. It changes no category. In this order:
 * - the category is neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY;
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
  return enqueue(async () => {
    // First: validate category
    const customCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);
    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
    if (!allCategories.includes(input.category)) {
      throw new ChangeError(400, NO_CATEGORY);
    }

    const sources = await readLabelSources(dir);
    const { matching, changing } = ruleEffect(sources, input.merchant, input.category);

    if (matching === 0) {
      throw new ChangeError(400, NO_MATCH);
    }

    if (Object.hasOwn(sources.rules, input.merchant) && sources.rules[input.merchant] === input.category) {
      throw new ChangeError(400, RULE_EXISTS);
    }

    const proposals = await listRuleProposals(dir);
    const existing = proposals.find(
      (p) => p.proposal.merchant === input.merchant && p.proposal.category === input.category
    );

    if (existing) {
      return {
        status: WAITING,
        proposalId: existing.id,
        matchingTransactions: matching,
        changingTransactions: changing,
      };
    }

    const proposalId = randomUUID();
    await writeRuleProposal(dir, proposalId, { kind: "rule", merchant: input.merchant, category: input.category });

    for (const p of proposals) {
      if (p.proposal.merchant === input.merchant) {
        await deleteRuleProposal(dir, p.id);
      }
    }

    return {
      status: WAITING,
      proposalId,
      matchingTransactions: matching,
      changingTransactions: changing,
    };
  });
}
// FACTORY:END propose-rule

// FACTORY:BEGIN set-user-label
/**
 * The user's own choice, inside enqueue: stores { category, setBy: "user" } for the transaction
 * in LABELS_FILE, keeping all other labels. An id no transaction has: ChangeError 404
 * NO_TRANSACTION, nothing written. A category neither in CATEGORIES nor in CATEGORIES_FILE:
 * ChangeError 400 NO_CATEGORY, nothing written.
 */
export function setUserLabel(dir: string, input: SetLabelInput): Promise<void> {
  return enqueue(async () => {
    const sources = await readLabelSources(dir);
    const txIds = new Set(sources.transactions.map((tx) => tx.id));

    if (!txIds.has(input.transactionId)) {
      throw new ChangeError(404, NO_TRANSACTION);
    }

    // Validate category
    const customCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);
    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
    if (!allCategories.includes(input.category)) {
      throw new ChangeError(400, NO_CATEGORY);
    }

    const existingLabels = await readDataFile(dir, LABELS_FILE);
    const newLabels: Record<string, Label> = Object.fromEntries(
      Object.entries(existingLabels)
    );
    newLabels[input.transactionId] = { category: input.category, setBy: "user" };

    await writeDataFile(dir, LABELS_FILE, newLabels);
  });
}
// FACTORY:END set-user-label

// FACTORY:BEGIN approve-rule
/**
 * Inside enqueue: finds `id` among listRuleProposals(dir) (never builds a path from `id` before
 * that, so "../rules" touches no file); not there: ChangeError 404 NO_PROPOSAL. Else writes
 * RULES_FILE with that merchant's rule added or replaced (Object.fromEntries), then deletes the
 * proposal. labels.json is not touched.
 */
export function approveRule(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listRuleProposals(dir);
    const found = proposals.find((p) => p.id === id);

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    const existingRules = await readDataFile(dir, RULES_FILE);
    const newRules: Record<string, Category> = Object.fromEntries(
      Object.entries(existingRules)
    );
    newRules[found.proposal.merchant] = found.proposal.category;

    await writeDataFile(dir, RULES_FILE, newRules);
    await deleteRuleProposal(dir, id);
  });
}
// FACTORY:END approve-rule

// FACTORY:BEGIN reject-rule
/**
 * Inside enqueue: finds `id` among listRuleProposals(dir); not there: ChangeError 404
 * NO_PROPOSAL. Else deletes the proposal and changes nothing else.
 */
export function rejectRule(dir: string, id: string): Promise<void> {
  return enqueue(async () => {
    const proposals = await listRuleProposals(dir);
    const found = proposals.find((p) => p.id === id);

    if (!found) {
      throw new ChangeError(404, NO_PROPOSAL);
    }

    await deleteRuleProposal(dir, id);
  });
}
// FACTORY:END reject-rule

// FACTORY:BEGIN remove-rule
/**
 * Inside enqueue: reads RULES_FILE; if not Object.hasOwn(rules, merchant): ChangeError 404
 * NO_RULE. Else writes the rules without that merchant. Nothing else changes.
 */
export function removeRule(dir: string, merchant: string): Promise<void> {
  return enqueue(async () => {
    const rules = await readDataFile(dir, RULES_FILE);

    if (!Object.hasOwn(rules, merchant)) {
      throw new ChangeError(404, NO_RULE);
    }

    const newRules: Record<string, Category> = Object.fromEntries(
      Object.entries(rules).filter(([key]) => key !== merchant)
    );

    await writeDataFile(dir, RULES_FILE, newRules);
  });
}
// FACTORY:END remove-rule

// FACTORY:BEGIN add-category
/**
 * Creates a category of the user's own, inside enqueue. In this order, writing nothing on
 * failure: normalizeCategoryName(raw) is null: ChangeError 400 BAD_NAME; the stored
 * CATEGORIES_FILE already has the name, ignoring case: 400 CATEGORY_EXISTS; it already has
 * MAX_CUSTOM_CATEGORIES: 400 TOO_MANY. Else writes the list with the normalized name at the end.
 */
export function addCategory(dir: string, raw: string): Promise<void> {
  return enqueue(async () => {
    const normalized = normalizeCategoryName(raw);
    if (normalized === null) {
      throw new ChangeError(400, BAD_NAME);
    }

    const existingCategories = await readDataFile(dir, CATEGORIES_FILE).catch(() => [] as string[]);

    // Check for case-insensitive duplicate
    if (existingCategories.some((c) => c.toLowerCase() === normalized.toLowerCase())) {
      throw new ChangeError(400, CATEGORY_EXISTS);
    }

    // Check if we've hit the limit
    if (existingCategories.length >= MAX_CUSTOM_CATEGORIES) {
      throw new ChangeError(400, TOO_MANY);
    }

    // Write the list with the new category appended
    await writeDataFile(dir, CATEGORIES_FILE, [...existingCategories, normalized]);
  });
}
// FACTORY:END add-category
