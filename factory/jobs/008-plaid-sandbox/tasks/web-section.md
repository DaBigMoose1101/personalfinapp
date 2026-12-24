target: packages/web/src/BanksSection.tsx
markers: bank-row, banks-section

## Functions

```ts
// FACTORY:BEGIN bank-row
/**
 * One bank, as <li> holding, in order:
 * - <p className="merchant">{bank.name}</p>
 * - <p className="note">Last synced {new Date(bank.syncedAt).toLocaleString()}</p>, or the text
 *   "Not synced yet" when syncedAt is null (one text node: use a template string);
 * - when bank.error: <p role="alert" className="banks-error">{bank.error}</p>
 * - when skippedAccounts > 0: <p className="note"> with exactly
 *   "1 account of a kind the app doesn't support" or "<n> accounts of a kind the app doesn't support"
 *   (one template string).
 * The name and errors are only ever React children, never HTML.
 */
export function BankRow({ bank }: { bank: ConnectedBank }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END bank-row

// FACTORY:BEGIN banks-section
/**
 * <section className="banks" aria-labelledby="banks-heading"> with, in order:
 * - <h2 id="banks-heading">Banks</h2>
 * - from {banks, problem, connect, cancel, sync} = useBanks(token, onLocked); while banks is null
 *   only the heading and the problem alert are shown.
 * - when banks.setup: <p className="banks-setup">{banks.setup}</p> and no buttons at all.
 *   Else <div className="bank-actions"> with <button type="button">Connect a bank</button> and, only
 *   when banks.banks has an item, <button type="button">Sync</button>. Both have
 *   aria-disabled={banks.status !== "idle"} (never the `disabled` attribute) and their click does
 *   nothing while not idle.
 * - when banks.linkUrl: <div className="bank-link"> with
 *   <a href={banks.linkUrl} target="_blank" rel="noopener noreferrer">Continue to Plaid</a>,
 *   <p>Finish in the Plaid tab, then come back here.</p> and <button type="button">Cancel</button>
 *   (calls cancel(), and focuses the "Connect a bank" button through a ref, since this button goes).
 * - when banks.status is "syncing": <p role="status">Syncing...</p>
 * - <p role="alert" className="banks-error"> for banks.error, and one for `problem`, each only when
 *   not null.
 * - when banks.banks has an item: <ul className="rules"> with <BankRow key={bank.id} bank={bank} />
 *   for each.
 */
export function BanksSection({ token, onLocked }: { token: string; onLocked: () => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END banks-section
```

## Context

- useBanks: packages/web/src/banks.ts (returns banks, problem, connect, cancel, sync). ConnectedBank and BankState: packages/shared/src/banks.ts. Style like packages/web/src/ChatSection.tsx. Classes are already in styles.css.

## Tests

packages/web/src/banks.test.tsx

## Constraints

Only the imports already in the file. No inline styles. No new functions at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess.
