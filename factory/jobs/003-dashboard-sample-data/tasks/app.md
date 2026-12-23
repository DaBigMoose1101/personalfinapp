target: packages/web/src/App.tsx
markers: dashboard, app

## Functions
```ts
/**
 * The loaded data.
 * No accounts and no transactions:
 *   <section className="empty-state"> with <h2>No accounts yet</h2> and
 *   <p>Run npm run sample-data in the project folder, then reload this page.</p>
 * Otherwise a fragment:
 *   <p className="note">Showing sample data. These accounts and transactions are made up.</p>,
 *   <AccountsSection accounts>, <CashFlowSection cashFlow>,
 *   <TransactionsSection transactions accounts>, in that order.
 */
function Dashboard({ overview }: { overview: Overview }): ReactElement {
  throw new Error("not implemented");
}

/**
 * The page: a fragment of <header> (with the only <h1>, showing APP_NAME) and <main>.
 * With a token, calls loadOverview(token, signal) in an effect, and aborts that request (with
 * an AbortController) on unmount; a result that arrives after the abort is ignored. With a null
 * token no request is ever made. <main> shows, by state:
 * - token null, or "locked": <section className="empty-state"> with
 *   <h2>Open the link from your terminal</h2> and
 *   <p>Run npm start, then open the full address it prints.</p>
 * - "loading" (also the first render with a token):
 *   <p className="empty-state" role="status">Loading your finances...</p>
 * - "error": <div className="empty-state" role="alert"> with
 *   <p>Couldn't load your finances</p>, <p>{message}</p> and
 *   <button type="button">Try again</button>. The button shows "loading" again and repeats the
 *   request (for example by counting attempts in state that the effect depends on).
 * - "loaded": <Dashboard overview>.
 */
export function App({ token }: { token: string | null }): ReactElement {
  throw new Error("not implemented");
}
```

## Context
Imported in the target file: APP_NAME, AccountsSection({accounts}), CashFlowSection({cashFlow}), TransactionsSection({transactions, accounts}), loadOverview(token, signal): Promise<LoadState> (never rejects), useEffect, useState. LoadState (packages/web/src/load.ts) is {status:"locked"} | {status:"loading"} | {status:"error"; message} | {status:"loaded"; overview}. Overview is {accounts, transactions, cashFlow}.

## Tests
packages/web/src/App.test.tsx

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. React 19 with the automatic JSX runtime; do not import React. Use className, never style. Arrow functions for event handlers and effect callbacks are fine.
