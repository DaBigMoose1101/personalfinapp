target: packages/web/src/AccountsSection.tsx
markers: accounts-section

## Functions
```ts
/**
 * The accounts, in their given order:
 * <section aria-labelledby="accounts-heading">
 *   <h2 id="accounts-heading">Accounts</h2>
 *   <div className="table-scroll" tabIndex={0}>
 *     <table aria-label="Accounts">
 *       a <thead> row of <th scope="col">: Account, Institution, Type, Balance (className "amount")
 *       a <tbody> with one <tr> per account (key: id) of <td>: name, institution,
 *       TYPE_NAMES[type], formatBalance(account) (className "amount")
 * No inline styles.
 */
export function AccountsSection({ accounts }: { accounts: Account[] }): ReactElement {
  throw new Error("not implemented");
}
```

## Context
TYPE_NAMES is declared in the target file; formatBalance(account) is imported.

## Tests
packages/web/src/App.test.tsx, "lists the accounts"

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. React 19 with the automatic JSX runtime; do not import React. Use className, never style. 
