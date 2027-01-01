target: packages/web/src/PageNav.tsx
markers: page-link, page-nav

## Functions
```ts
// FACTORY:BEGIN page-link
/**
 * A real link, <a href={path} ref={ref}>{children}</a>, `path` being that of page `to` in PAGES,
 * with aria-current="page" only when `current` is true (no aria-current attribute otherwise).
 * onClick calls event.preventDefault() and go(to) only for a plain left click: event.button === 0,
 * none of metaKey, ctrlKey, shiftKey, altKey, and not already event.defaultPrevented. Every other
 * click is left to the browser (neither call). No key handler: Enter works because it is a link.
 */
export function PageLink({ to, go, children, current, ref }: PageLinkProps): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END page-link

// FACTORY:BEGIN page-nav
/**
 * <nav aria-label="Pages"> with a <ul> of one <li key={id}> per entry of PAGES, in order, each
 * holding a <PageLink to={id} go={go}> with the label as its text; the one whose id is `page` has
 * current.
 * Focus: when `page` changes after the first render, by any route, the link of the new page is
 * focused with focus({ preventScroll: true }). Nothing takes focus on the first render, also under
 * StrictMode, which runs effects twice: keep a ref holding the last page (initially `page`),
 * compare with it in an effect on [page], and do nothing when equal. Don't use a "first run" flag.
 * The links are reached through their `ref` prop (for example one ref to the current link, or a
 * ref to the <nav> and querySelector('[aria-current="page"]')).
 */
export function PageNav({ page, go }: { page: PageId; go: (page: PageId) => void }): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END page-nav
```

## Context
PageLinkProps is declared above the stubs. PAGES: packages/shared/src/pages.ts. React 19: `ref` is an ordinary prop.

## Tests
packages/web/src/PageNav.test.tsx

## Constraints
Only the imports already at the top of the file. No new exports or module-level declarations. No inline styles, no dangerouslySetInnerHTML.
