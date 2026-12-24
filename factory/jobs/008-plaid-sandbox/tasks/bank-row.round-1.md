target: packages/web/src/BanksSection.tsx
markers: bank-row

## Current code

```ts
// FACTORY:BEGIN bank-row
/**
 * One bank, as <li> holding, in order:
 * - <p className="merchant">{bank.name}</p>
 * - <p className="note">Last synced {formatDateTime(bank.syncedAt)}</p>, or the text
 *   "Not synced yet" when syncedAt is null (one text node: use a template string);
 * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
 * - when skippedAccounts > 0: <p className="note"> with exactly
 *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
 *   (one template string).
 * The name and errors are only ever React children, never HTML.
 */
export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
  return (
    <li>
      <p className="merchant">{bank.name}</p>
      <p className="note">
        {bank.syncedAt == null
          ? "Not synced yet"
          : `Last synced ${new Date(bank.syncedAt).toLocaleString()}`}
      </p>
      {bank.error != null && <p role="alert" className="banks-error">{bank.error}</p>}
      {bank.skippedAccounts > 0 && (
        <p className="note">
          {bank.skippedAccounts === 1
            ? "1 account of a kind the app doesn't support"
            : `${bank.skippedAccounts} accounts of a kind the app doesn't support`}
        </p>
      )}
    </li>
  );
}
// FACTORY:END bank-row
```

## Diagnosis and fixes

The "Last synced" date uses toLocaleString(), unlike the rest of the dashboard.
1. Use `formatDateTime(bank.syncedAt)` (already imported from ./format.ts). Keep the line one text node (a template string). Change nothing else.

## Context

formatDateTime(iso: string): string

## Tests

packages/web/src/banks.test.tsx

## Constraints

Do NOT read any file; call write_function for each marker straight away. Only the imports already in the file. No new module-level functions (local functions inside a body are fine). Strict TypeScript.
