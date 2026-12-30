# patch receipts.ts.patch-2

target: packages/shared/src/receipts.ts
markers: settle-receipts, settle-labels

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief and understand what needs to be fixed.

For `settleReceipts`:
- The issue is that an "open" receipt with two or more candidates sets `changed = true` on every pass, causing an infinite loop.
- The fix is to change the condition from `candidates.length >= 2` to `candidates.length >= 2 && wanted === "approved"`.
- This means only "approved" receipts should be set to "open" when they have 2+ candidates, not "open" receipts.

For `settleLabels`:
- The current implementation drops every "email-expense-..." label that belongs to no receipt in the list.
- The fix is to start with a copy of ALL labels using `const result: Record<string, Label> = { ...labels }`.
- Then for each receipt with that key:
  - "rejected": delete result[key]
  - "attached": if the target has no label (Object.hasOwn) or has setBy "agent" while this one is "user", set result[target] = label; then delete result[key]
  - "open"/"approved": nothing (keep the old key)

Let me now write the corrected functions.

For `settleReceipts`:
- Change line `} else if (candidates.length >= 2) {` to `} else if (candidates.length >= 2 && wanted === "approved") {`

For `settleLabels`:
- Change `const result: Record<string, Label> = {};` to `const result: Record<string, Label> = { ...labels };`
- Remove the initial loop that copies non-email-expense labels
- For "rejected": add `delete result[key];`
- For "attached": move the label logic and ensure we delete the old key
- For "open"/"approved": do nothing (the label is already in result from the initial copy)

Let me write the corrected code for both functions.

### Tool read_file

```
{"path":"packages/shared/src/receipts.ts"}
```

→

```
    1  // Matching email receipts to bank transactions. Pure functions; no zod reaches the web bundle
    2  // (only types come from schemas.ts). Every function leaves its inputs unchanged.
    3  import { dayNumber } from "./forecast.ts";
    4  import type { DataSet } from "./reports.ts";
    5  import type { Label, Receipt, Transaction } from "./schemas.ts";
    6  
    7  /** A receipt matches a transaction dated at most this many days before it... */
    8  export const DAYS_BEFORE = 5;
    9  /** ...and at most this many days after it. */
   10  export const DAYS_AFTER = 10;
   11  /** The accountId of the transactions made from approved receipts. No account has it. */
   12  export const EMAIL_ACCOUNT_ID = "email-receipts";
   13  /** A receipt's transaction and label id is this followed by the receipt's id. */
   14  export const EMAIL_EXPENSE_PREFIX = "email-expense-";
   15  /** How many receipts may be open at once. */
   16  export const MAX_OPEN_RECEIPTS = 100;
   17  
   18  // FACTORY:BEGIN candidates-for
   19  /**
   20   * The bank transactions this receipt could belong to: amountCents === -receipt.amountCents, dated
   21   * from DAYS_BEFORE days before to DAYS_AFTER days after receipt.date (both inclusive, compare with
   22   * dayNumber), id not in `taken`, and neither id nor pendingTransactionId in receipt.declinedIds.
   23   * Pending transactions and transfers count. A new array sorted by date, then id (plain <).
   24   */
   25  export function candidatesFor(receipt: Receipt, bank: Transaction[], taken: ReadonlySet<string>): Transaction[] {
   26    const receiptDay = dayNumber(receipt.date);
   27    const minDay = receiptDay - DAYS_BEFORE;
   28    const maxDay = receiptDay + DAYS_AFTER;
   29  
   30    return bank
   31      .filter((tx) => {
   32        if (tx.amountCents !== -receipt.amountCents) return false;
   33        const txDay = dayNumber(tx.date);
   34        if (txDay < minDay || txDay > maxDay) return false;
   35        if (taken.has(tx.id)) return false;
   36        if (receipt.declinedIds.includes(tx.id)) return false;
   37        if (tx.pendingTransactionId !== null && receipt.declinedIds.includes(tx.pendingTransactionId)) return false;
   38        return true;
   39      })
   40      .sort((a, b) => {
   41        if (a.date < b.date) return -1;
   42        if (a.date > b.date) return 1;
   43        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
   44      });
   45  }
   46  // FACTORY:END candidates-for
   47  
   48  // FACTORY:BEGIN settle-receipts
   49  /**
   50   * Brings the receipts up to date with the bank transactions. A new array in the same order, with
   51   * changed receipts copied (inputs are never mutated). Running it again on its result changes
   52   * nothing.
   53   * 1. An "attached" receipt whose transactionId is no bank transaction's id: if a bank transaction
   54   *    has pendingTransactionId equal to it, and no receipt has that transaction's id as
   55   *    transactionId, the receipt moves there (stays "attached"); else it becomes "open" with
   56   *    transactionId null.
   57   * 2. Repeat until a whole pass changes nothing: first the "approved" receipts in array order, then
   58   *    the "open" ones in array order. For each, taken = the transactionIds of all attached receipts
   59   *    at that moment, and candidates = candidatesFor(receipt, bank, taken):
   60   *    exactly one: status "attached", transactionId its id;
   61   *    two or more and the receipt is "approved": status "open";
   62   *    otherwise unchanged.
   63   * "rejected" receipts are never changed.
   64   */
   65  export function settleReceipts(receipts: Receipt[], bank: Transaction[]): Receipt[] {
   66    let current = receipts.map((r) => ({ ...r }));
   67  
   68    const bankById = new Map<string, Transaction>();
   69    for (const tx of bank) {
   70      bankById.set(tx.id, tx);
   71    }
   72  
   73    for (const r of current) {
   7
```

### Tool read_file

```
{"path":"packages/shared/src/receipts.test.ts"}
```

→

```
    1  // Spec 022, AC5 and the pure parts of AC9, AC10 and AC12.
    2  import { describe, expect, it } from "vitest";
    3  import {
    4    candidatesFor,
    5    possibleDuplicate,
    6    receiptTransactions,
    7    settleLabels,
    8    settleReceipts,
    9    withinBankDates,
   10  } from "./receipts.ts";
   11  import type { Label, Receipt, Transaction } from "./schemas.ts";
   12  
   13  const tx = (id: string, date = "2026-03-10", fields: Partial<Transaction> = {}): Transaction => ({
   14    id, accountId: "a1", date, amountCents: -2250, description: "SHOP", merchant: "Shop", pending: false,
   15    pendingTransactionId: null, ...fields,
   16  });
   17  const receipt = (id: string, fields: Partial<Receipt> = {}): Receipt => ({
   18    id, inboxId: "i", messageId: id, fingerprint: "0".repeat(64), subject: "Receipt", receivedAt: "2026-03-10T12:00:00.000Z",
   19    merchant: "Shop", amountCents: 2250, date: "2026-03-10", mentionsRefund: false, status: "open", transactionId: null,
   20    declinedIds: [], ...fields,
   21  });
   22  const attached = (id: string, transactionId: string, fields: Partial<Receipt> = {}) =>
   23    receipt(id, { status: "attached", transactionId, ...fields });
   24  const state = (receipts: Receipt[]) => receipts.map((r) => [r.id, r.status, r.transactionId]);
   25  const freeze = <T>(value: T): T => {
   26    if (value !== null && typeof value === "object") {
   27      Object.values(value).forEach(freeze);
   28      Object.freeze(value);
   29    }
   30    return value;
   31  };
   32  
   33  describe("candidatesFor", () => {
   34    const ids = (bank: Transaction[], fields: Partial<Receipt> = {}, taken: string[] = []) =>
   35      candidatesFor(receipt("r", fields), bank, new Set(taken)).map((t) => t.id);
   36  
   37    it("takes the window from 5 days before to 10 days after, sorted by date then id", () => {
   38      const bank = [tx("late", "2026-03-20"), tx("tooLate", "2026-03-21"), tx("b", "2026-03-05"), tx("a", "2026-03-05"), tx("early", "2026-03-04")];
   39      expect(ids(bank)).toEqual(["a", "b", "late"]);
   40    });
   41  
   42    it("crosses months and years", () => {
   43      expect(ids([tx("x", "2025-12-28")], { date: "2026-01-02" })).toEqual(["x"]);
   44    });
   45  
   46    it("leaves out inflows and other amounts, and keeps pending ones and transfers", () => {
   47      const bank = [tx("in", "2026-03-10", { amountCents: 2250 }), tx("other", "2026-03-10", { amountCents: -2251 }),
   48        tx("p", "2026-03-10", { pending: true }), tx("t", "2026-03-10", { description: "TRANSFER" })];
   49      expect(ids(bank)).toEqual(["p", "t"]);
   50    });
   51  
   52    it("leaves out taken and declined ones, also a declined pending one once posted", () => {
   53      const bank = [tx("a"), tx("b"), tx("c", "2026-03-10", { pendingTransactionId: "p1" }), tx("d")];
   54      expect(ids(bank, { declinedIds: ["b", "p1"] }, ["a"])).toEqual(["d"]);
   55    });
   56  });
   57  
   58  describe("settleReceipts", () => {
   59    it("attaches a single match and leaves several or none", () => {
   60      expect(state(settleReceipts([receipt("r")], [tx("t1")]))).toEqual([["r", "attached", "t1"]]);
   61      expect(state(settleReceipts([receipt("r")], [tx("t1"), tx("t2")]))).toEqual([["r", "open", null]]);
   62      expect(state(settleReceipts([receipt("r")], []))).toEqual([["r", "open", null]]);
   63      expect(state(settleReceipts([receipt("r", { status: "approved" })], []))).toEqual([["r", "approved", null]]);
   64      expect(state(settleReceipts([receipt("r", { status: "rejected" })], [tx("t1")]))).toEqual([["r", "rejected", null]]);
   65    });
   66  
   67    it("opens an approved receipt with several matches", () => {
   68      expect(state(settleReceipts([receipt("r", { status: "approved" })], [tx("t1"), tx("t2")]))).toEqual([["r", "open", null]]);
   69    });
   70  
   71    it("lets two receipts share two identical transacti
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear picture of both functions. Let me write the corrected versions:

For `settleReceipts`:
- The issue is on line 123: `} else if (candidates.length >= 2) {` should be `} else if (candidates.length >= 2 && wanted === "approved") {`
- This prevents "open" receipts with 2+ candidates from setting changed=true repeatedly.

For `settleLabels`:
- Start with `const result: Record<string, Label> = { ...labels };` instead of `{}`
- Remove the initial loop that copies non-email-expense labels
- For "rejected": add `delete result[key];`
- For "attached": move the label logic and ensure we delete the old key after
- For "open"/"approved": do nothing (the label is already in result from the initial copy)

Let me write the corrected code:

### Tool write_function

```
{"marker":"settle-receipts","code":"/**\n * Brings the receipts up to date with the bank transactions. A new array in the same order, with\n * changed receipts copied (inputs are never mutated). Running it again on its result changes\n * nothing.\n * 1. An \"attached\" receipt whose transactionId is no bank transaction's id: if a bank transaction\n *    has pendingTransactionId equal to it, and no receipt has that transaction's id as\n *    transactionId, the receipt moves there (stays \"attached\"); else it becomes \"open\" with\n *    transactionId null.\n * 2. Repeat until a whole pass changes nothing: first the \"approved\" receipts in array order, then\n *    the \"open\" ones in array order. For each, taken = the transactionIds of all attached receipts\n *    at that moment, and candidates = candidatesFor(receipt, bank, taken):\n *    exactly one: status \"attached\", transactionId its id;\n *    two or more and the receipt is \"approved\": status \"open\";\n *    otherwise unchanged.\n * \"rejected\" receipts are never changed.\n */\nexport function settleReceipts(receipts: Receipt[], bank: Transaction[]): Receipt[] {\n  let current = receipts.map((r) => ({ ...r }));\n\n  const bankById = new Map<string, Transaction>();\n  for (const tx of bank) {\n    bankById.set(tx.id, tx);\n  }\n\n  for (const r of current) {\n    if (r.status !== \"attached\" || !r.transactionId) continue;\n    if (bankById.has(r.transactionId)) continue;\n\n    let foundPending = false;\n    let newTxId: string | null = null;\n\n    for (const btx of bank) {\n      if (btx.pendingTransactionId === r.transactionId) {\n        const isTaken = current.some((other) => other.transactionId === btx.id);\n        if (!isTaken) {\n          foundPending = true;\n          newTxId = btx.id;\n          break;\n        }\n      }\n    }\n\n    if (foundPending && newTxId) {\n      r.transactionId = newTxId;\n    } else {\n      r.status = \"open\";\n      r.transactionId = null;\n    }\n  }\n\n  let changed = true;\n  while (changed) {\n    changed = false;\n\n    const taken = new Set<string>();\n    for (const r of current) {\n      if (r.status === \"attached\" && r.transactionId) {\n        taken.add(r.transactionId);\n      }\n    }\n\n    for (const wanted of [\"approved\", \"open\"] as const) {\n      for (const r of current) {\n        if (r.status === \"rejected\") continue;\n        if (r.status !== wanted) continue;\n\n        const candidates = candidatesFor(r, bank, taken);\n\n        if (candidates.length === 1) {\n          const newTxId = candidates[0]!.id;\n          r.status = \"attached\";\n          r.transactionId = newTxId;\n          taken.add(newTxId);\n          changed = true;\n        } else if (candidates.length >= 2 && wanted === \"approved\") {\n          r.status = \"open\";\n          r.transactionId = null;\n          changed = true;\n        }\n      }\n    }\n  }\n\n  return current;\n}"}
```

→

```
OK: wrote 85 lines between the settle-receipts markers; still to write: settle-labels
```

### Tool write_function

```
{"marker":"settle-labels","code":"/**\n * Moves the labels of email expenses to where their receipts went. Returns a new record (inputs\n * unchanged). For each receipt with a label under EMAIL_EXPENSE_PREFIX + receipt.id:\n * - \"attached\": the label moves to receipt.transactionId if that id has no label, or has a label\n *   with setBy \"agent\" and this one has setBy \"user\"; a user's label there is never replaced.\n *   The old key is removed either way;\n * - \"rejected\": remove it;\n * - \"open\" or \"approved\": keep it.\n * All other labels stay. Look keys up with Object.hasOwn (ids such as \"constructor\" are safe).\n */\nexport function settleLabels(labels: Record<string, Label>, receipts: Receipt[]): Record<string, Label> {\n  const result: Record<string, Label> = { ...labels };\n\n  for (const receipt of receipts) {\n    const key = EMAIL_EXPENSE_PREFIX + receipt.id;\n    if (!Object.hasOwn(labels, key)) continue;\n\n    const label = labels[key]!;\n\n    if (receipt.status === \"rejected\") {\n      delete result[key];\n    } else if (receipt.status === \"attached\") {\n      const newKey = receipt.transactionId;\n      if (newKey) {\n        if (!Object.hasOwn(result, newKey)) {\n          result[newKey] = label;\n        } else {\n          const existing = result[newKey]!;\n          if (existing.setBy === \"agent\" && label.setBy === \"user\") {\n            result[newKey] = label;\n          }\n        }\n      }\n      delete result[key];\n    }\n    // \"open\" or \"approved\": keep the old key (already in result from initial copy)\n  }\n\n  return result;\n}"}
```

→

```
OK: wrote 40 lines between the settle-labels markers; all functions written
```

## Stopped: every marker written
