target: packages/server/src/overview.ts
markers: read-debt-payoff

## Functions
```ts
// FACTORY:BEGIN read-debt-payoff
/**
 * debtPayoff(data.accounts, data.transactions, <LIABILITIES_FILE>, <DEBT_INPUTS_FILE>), the two
 * files read with readDataFile (both imported from storage.ts). Writes nothing. A damaged file
 * rejects with DataFileError.
 */
export async function readDebtPayoff(dir: string, data: Pick<DataSet, "accounts" | "transactions">): Promise<DebtPayoff> {
  throw new Error("not implemented");
}
// FACTORY:END read-debt-payoff
```

## Context
- readDataFile, LIABILITIES_FILE, DEBT_INPUTS_FILE and debtPayoff are already imported
- debtPayoff(accounts, transactions, liabilities, inputs): packages/shared/src/debt-payoff.ts

## Tests
packages/server/src/debts-http.test.ts

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures. Never change an input. Plain < comparisons, never localeCompare. No clock reads. Money is integer cents, never -0. ESM with .ts extensions. 
