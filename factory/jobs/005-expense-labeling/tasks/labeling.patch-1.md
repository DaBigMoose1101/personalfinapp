target: packages/server/src/labeling.ts
markers: label-transactions

## Functions (current code)
```ts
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
  return enqueue(async () => {
    const sources = await readLabelSources(dir);
    const effective = effectiveLabels(sources);
    const txIds = new Set(sources.transactions.map((tx) => tx.id));

    const unknownIds: string[] = [];
    const keptUserChoice: string[] = [];
    let labeled = 0;

    for (const item of input.labels) {
      const { transactionId, category } = item;

      if (!txIds.has(transactionId)) {
        unknownIds.push(transactionId);
      } else if (Object.hasOwn(effective, transactionId) && effective[transactionId].setBy === "user") {
        keptUserChoice.push(transactionId);
      } else {
        labeled++;
      }
    }

    if (labeled === 0) {
      return { labeled: 0, keptUserChoice, unknownIds };
    }

    const existingLabels = await readDataFile(dir, LABELS_FILE);
    const newLabels: Record<string, Label> = Object.fromEntries(
      Object.entries(existingLabels)
    );

    for (const item of input.labels) {
      const { transactionId, category } = item;
      if (txIds.has(transactionId) && !Object.hasOwn(effective, transactionId)) {
        newLabels[transactionId] = { category, setBy: "agent" };
      }
    }

    await writeDataFile(dir, LABELS_FILE, newLabels);

    return { labeled, keptUserChoice, unknownIds };
  });
}
```

## Failure
labeling.test.ts "labels what it may and reports the rest in input order": the transaction "agent" already has a stored agent label "travel"; labeling it "health" must overwrite it, but it stayed "travel". tsc: effective[transactionId] is possibly undefined (noUncheckedIndexedAccess).

## Diagnosis
The second loop only stores ids with NO effective label, so existing agent labels are never replaced, although they are counted in `labeled`.

## Fixes
1. Use one loop: for every id that is counted, also record the update `[transactionId, { category, setBy: "agent" }]` in a local array.
2. Write Object.fromEntries([...Object.entries(sources.labels), ...updates]) with writeDataFile (no second read of LABELS_FILE).
3. Write `effective[transactionId]!.setBy` after the Object.hasOwn check.

## Context
sources.labels is the stored labels record (packages/server/src/overview.ts readLabelSources).

## Tests
describe("labelTransactions") in packages/server/src/labeling.test.ts

## Constraints
Use only the imports already in the file; keep the signature exactly.
