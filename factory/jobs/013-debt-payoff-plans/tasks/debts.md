target: packages/server/src/debts.ts
markers: set-extra-payment, set-debt-terms

## Functions
```ts
// FACTORY:BEGIN set-extra-payment
/**
 * Inside enqueue: reads DEBT_INPUTS_FILE and writes it with extraCents =
 * parseDollarsOrZero(input.extraPayment)! (the input is already validated), keeping `terms`.
 * A damaged file rejects with its DataFileError and is left as it is.
 */
export function setExtraPayment(dir: string, input: SetExtraPaymentInput): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END set-extra-payment
```
```ts
// FACTORY:BEGIN set-debt-terms
/**
 * Inside enqueue:
 * - ACCOUNTS_FILE has no account with id input.accountId and type "credit" or "loan" (the balance
 *   doesn't matter): throw new ChangeError(404, NO_DEBT), writing nothing;
 * - aprPercent = input.apr === null ? null : parsePercent(input.apr)!;
 *   minimumPaymentCents = input.minimumPayment === null ? null : parseDollarsOrZero(input.minimumPayment)!
 *   (0 is a value, not null);
 * - in DEBT_INPUTS_FILE's terms, both null removes this account's entry (none there is fine);
 *   else { accountId, aprPercent, minimumPaymentCents } replaces the entry in its place, or is
 *   appended. extraCents and the other entries are kept. Write the file.
 */
export function setDebtTerms(dir: string, input: SetDebtTermsInput): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END set-debt-terms
```

## Context
- enqueue(task): packages/server/src/queue.ts
- readDataFile(dir, file), writeDataFile(dir, file, value): packages/server/src/storage.ts
- ChangeError(status, message): packages/server/src/labeling.ts
- DebtInputs, Account: packages/shared/src/schemas.ts

## Tests
packages/server/src/debts-http.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. 
