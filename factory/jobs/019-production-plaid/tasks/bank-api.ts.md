target: packages/server/src/bank-api.ts
markers: bank-connections-report

## Functions
```ts
// FACTORY:BEGIN bank-connections-report
/**
 * What the agent may know about the banks: how fresh the stored data is. `banks` is undefined in
 * sample mode: return { available: false, status: "idle", setup: null, banks: [] }. Else from
 * banks.state() only (no other call, no Plaid request): { available: true, status, setup, banks:
 * one per state bank, in order: { needsSignIn, lastSyncedAt: syncedAt, problem: error,
 * untrusted: { name: cleanBankText(name) } } }. Exactly these keys: never a bank id, linkUrl,
 * signInBankId, slots or any other field.
 */
export function bankConnectionsReport(banks: Banks | undefined): BankConnections {
  throw new Error("not implemented");
}
// FACTORY:END bank-connections-report
```

## Context
Your context is small: read only what you need, not whole large files.
Type BankConnections is at the top of packages/server/src/bank-api.ts; BankState is in packages/shared/src/banks.ts; cleanBankText is imported.

## Tests
packages/server/src/banks-agent-http.test.ts (describe GET bank-connections)

## Constraints
- No new functions, imports or exports beyond what is listed here; the file's imports are already in place.
- Strict TypeScript with noUncheckedIndexedAccess.

