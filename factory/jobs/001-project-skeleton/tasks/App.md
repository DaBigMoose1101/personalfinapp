target: packages/web/src/App.tsx
markers: app

## Functions

```ts
// FACTORY:BEGIN app
/**
 * The empty dashboard. Takes no props and makes no requests. Returns a fragment with:
 * - <header> containing the page's only <h1>, showing APP_NAME;
 * - <main> containing <section className="empty-state"> with an <h2> reading
 *   "No accounts yet" and a <p> reading
 *   "Your accounts, transactions and charts will appear here."
 * No buttons, links or inline styles.
 */
export function App(): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END app
```

## Context

Already imported: APP_NAME from @finapp/shared, type ReactElement. styles.css styles header, h1, main, .empty-state, h2 and .empty-state p.

## Tests

packages/web/src/App.test.tsx

## Constraints

- No new imports, no hooks, no inline styles.
