target: packages/web/src/page.ts
markers: use-page

## Functions
```ts
// FACTORY:BEGIN use-page
/**
 * The shown page and how to change it.
 * - The first page is pageAt(window.location.pathname).
 * - go(next), when `next` is not the shown page: history.pushState(null, "", path), with that
 *   page's `path` from PAGES only (no query, no hash), then set the page, then
 *   window.scrollTo(0, 0). When `next` is the shown page: no history entry, only the scroll.
 * - A "popstate" listener on window (added in an effect and removed on unmount) sets the page to
 *   pageAt(window.location.pathname). It does not scroll; the browser does.
 * - An effect sets document.title to `<label> - ${APP_NAME}` (the page's label from PAGES) on the
 *   first render and on each change.
 * Never throws.
 */
export function usePage(): { page: PageId; go(page: PageId): void } {
  throw new Error("not implemented");
}
// FACTORY:END use-page
```

## Context
PAGES, pageAt, PageId: packages/shared/src/pages.ts. APP_NAME is the app's display name. useState and useEffect are imported.

## Tests
packages/web/src/page.test.tsx

## Constraints
Only the imports already at the top of the file. No new exports or module-level declarations. Don't put side effects (pushState, scrollTo) inside a state updater function; StrictMode runs updaters twice.
