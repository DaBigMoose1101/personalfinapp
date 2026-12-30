target: packages/shared/src/receipts.ts
markers: settle-receipts, settle-labels

## Functions (current code)
```ts
/**
 * Brings the receipts up to date with the bank transactions. A new array in the same order, with
 * changed receipts copied (inputs are never mutated). Running it again on its result changes
 * nothing.
 * 1. An "attached" receipt whose transactionId is no bank transaction's id: if a bank transaction
 *    has pendingTransactionId equal to it, and no receipt has that transaction's id as
 *    transactionId, the receipt moves there (stays "attached"); else it becomes "open" with
 *    transactionId null.
 * 2. Repeat until a whole pass changes nothing: first the "approved" receipts in array order, then
 *    the "open" ones in array order. For each, taken = the transactionIds of all attached receipts
 *    at that moment, and candidates = candidatesFor(receipt, bank, taken):
 *    exactly one: status "attached", transactionId its id;
 *    two or more and the receipt is "approved": status "open";
 *    otherwise unchanged.
 * "rejected" receipts are never changed.
 */
export function settleReceipts(receipts: Receipt[], bank: Transaction[]): Receipt[] {
  let current = receipts.map((r) => ({ ...r }));

  const bankById = new Map<string, Transaction>();
  for (const tx of bank) {
    bankById.set(tx.id, tx);
  }

  for (const r of current) {
    if (r.status !== "attached" || !r.transactionId) continue;
    if (bankById.has(r.transactionId)) continue;

    let foundPending = false;
    let newTxId: string | null = null;

    for (const btx of bank) {
      if (btx.pendingTransactionId === r.transactionId) {
        const isTaken = current.some((other) => other.transactionId === btx.id);
        if (!isTaken) {
          foundPending = true;
          newTxId = btx.id;
          break;
        }
      }
    }

    if (foundPending && newTxId) {
      r.transactionId = newTxId;
    } else {
      r.status = "open";
      r.transactionId = null;
    }
  }

  let changed = true;
  while (changed) {
    changed = false;

    const taken = new Set<string>();
    for (const r of current) {
      if (r.status === "attached" && r.transactionId) {
        taken.add(r.transactionId);
      }
    }

    for (const wanted of ["approved", "open"] as const) {
      for (const r of current) {
        if (r.status === "rejected") continue;
        if (r.status !== wanted) continue;

        const candidates = candidatesFor(r, bank, taken);

        if (candidates.length === 1) {
          const newTxId = candidates[0]!.id;
          r.status = "attached";
          r.transactionId = newTxId;
          taken.add(newTxId);
          changed = true;
        } else if (candidates.length >= 2) {
          r.status = "open";
          r.transactionId = null;
          changed = true;
        }
      }
    }
  }

  return current;
}

/**
 * Moves the labels of email expenses to where their receipts went. Returns a new record (inputs
 * unchanged). For each receipt with a label under EMAIL_EXPENSE_PREFIX + receipt.id:
 * - "attached": the label moves to receipt.transactionId if that id has no label, or has a label
 *   with setBy "agent" and this one has setBy "user"; a user's label there is never replaced.
 *   The old key is removed either way;
 * - "rejected": remove it;
 * - "open" or "approved": keep it.
 * All other labels stay. Look keys up with Object.hasOwn (ids such as "constructor" are safe).
 */
export function settleLabels(labels: Record<string, Label>, receipts: Receipt[]): Record<string, Label> {
  const result: Record<string, Label> = {};

  // Copy all labels that are not email-expense-<id>
  for (const key of Object.keys(labels)) {
    if (!key.startsWith(EMAIL_EXPENSE_PREFIX)) {
      result[key] = labels[key]!;
    }
  }

  // Process each receipt
  for (const receipt of receipts) {
    const key = EMAIL_EXPENSE_PREFIX + receipt.id;
    if (!Object.hasOwn(labels, key)) continue;

    const label = labels[key]!;

    if (receipt.status === "rejected") {
      // Remove the old key (already excluded from result above)
      continue;
    }

    if (receipt.status === "attached") {
      const newKey = receipt.transactionId;
      if (newKey) {
        // Check if we can move the label
        if (!Object.hasOwn(result, newKey)) {
          // No label at new key, move it
          result[newKey] = label;
        } else {
          const existing = result[newKey]!;
          // Only replace if existing is "agent" and we are "user"
          if (existing.setBy === "agent" && label.setBy === "user") {
            result[newKey] = label;
          }
          // Otherwise keep existing (user's label is never replaced)
        }
      }
      // If transactionId is null, we just don't add to result (old key already excluded)
    } else {
      // "open" or "approved": keep the old key
      result[key] = label;
    }
  }

  return result;
}

```
## Output
The test run never finishes: settleReceipts loops forever.

## Diagnosis and fixes
1. settleReceipts: an "open" receipt with two or more candidates sets changed = true on every pass. The `candidates.length >= 2` branch must be `candidates.length >= 2 && wanted === "approved"`. Nothing else may set changed.
2. settleLabels: it drops every "email-expense-..." label that belongs to no receipt in the list. Those must stay. Start with a copy of ALL labels (const result: Record<string, Label> = { ...labels }), then for each receipt with that key: "rejected": delete result[key]; "attached": if the target has no label (Object.hasOwn) or has setBy "agent" while this one is "user", set result[target] = label; then delete result[key]; "open"/"approved": nothing.

## Tests
packages/shared/src/receipts.test.ts: describe blocks settleReceipts and settleLabels.

## Constraints
No new top-level functions or imports. No `any`.
