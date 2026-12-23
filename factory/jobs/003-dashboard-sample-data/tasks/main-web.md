target: packages/web/src/main.tsx
markers: render-app

## Functions
```ts
/**
 * Takes the token with takeToken(window.location, window.history, window.sessionStorage), then
 * renders into `root`: <StrictMode><App key={token} token={token} /></StrictMode>. The key makes
 * a new token remount the page, so it loads again. (A null token needs a key too: use "".)
 */
function renderApp(root: Root): void {
  throw new Error("not implemented");
}
```

## Context
StrictMode, Root, App({token}) and takeToken(location, history, storage): string | null are imported. The top-level code that calls renderApp is already written.

## Tests
packages/web/src/main.test.tsx

## Constraints
TypeScript, erasable syntax only, noUncheckedIndexedAccess on. Add no imports, functions or exports beyond the stubs; keep each signature and doc comment exactly. React 19 with the automatic JSX runtime; do not import React. Use className, never style. 
