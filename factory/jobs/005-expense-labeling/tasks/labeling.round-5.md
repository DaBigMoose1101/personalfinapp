target: packages/server/src/labeling.ts
markers: label-transactions, propose-rule, set-user-label, add-category

## Functions (current code)
```ts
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
```

## Failure
With a damaged categories.json, addCategory succeeds and overwrites the file, losing the user's categories; the other three report "No category has that name" instead of failing with DataFileError.

## Diagnosis
Each function has `.catch(() => [] as string[])` after readDataFile(dir, CATEGORIES_FILE). readDataFile already returns [] for a missing file, so the catch only hides real errors.

## Fixes
1. In all four functions remove the `.catch(() => [] as string[])`. Change nothing else.

## Context
readDataFile: packages/server/src/storage.ts.

## Tests
describe("a damaged categories.json") in packages/server/src/labeling.test.ts

## Constraints
Use only the imports already in the file; keep each signature and doc comment exactly.
