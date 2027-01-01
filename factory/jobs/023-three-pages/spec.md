# 023: Three pages

## Goal

The dashboard becomes three pages, Home, Analysis and Account, so the user sees what needs attention first instead of
scrolling through one long page. Each page has an address that survives reload, back and forward.

## Scope

**In:** three addresses, navigation, moving the existing sections, the no-accounts pointers, docs.

**Out:** new or changed sections, a chat page or icon, an "At a glance" table, keeping form text across a reload, a router
dependency, changes to the API, the token's storage, the agent's tools or the launch link (it still opens Home).

## Approach

### `packages/shared/src/pages.ts` (new; add `"./pages"` to the package's exports; no zod)

```ts
export type PageId = "home" | "analysis" | "account";
export const PAGES: readonly { id: PageId; path: string; label: string }[]; // in this order:
// home "/" "Home", analysis "/analysis" "Analysis", account "/account" "Account"
export function pageAt(pathname: string): PageId; // exact match on path; anything else is "home"
```

### `packages/server/src/static.ts`

`resolveStaticPath`: after the existing checks, a decoded path equal to any `PAGES` path maps to `<root>/index.html`. Everything
else is unchanged: `/analysis/`, `/Analysis`, `/analysis/x` and `/nope` stay 404. Host, Origin, method and header rules apply as
for `/`. `server.ts` needs no code change.

### `packages/web/src/page.ts` (new)

`usePage(): { page: PageId; go(page: PageId): void }`

- Starts at `pageAt(window.location.pathname)`.
- `go` to another page: `history.pushState(null, "", path)` (path only), set the page, then `window.scrollTo(0, 0)`. `go` to the
  current page: no history entry, only the scroll.
- A `popstate` listener (removed on unmount) sets the page from `location.pathname`. It doesn't scroll; the browser does.
- Sets `document.title` to `<label> - Personal Finance` (use `APP_NAME`) on first render and on each change.

### `packages/web/src/PageNav.tsx` (new)

- `PageLink({ to, go, children, current?, ref? })`: a real `<a href={path}>`, with `aria-current="page"` only when `current`. A click
  calls `preventDefault()` and `go(to)` only if it is a plain left click (`button === 0`, no meta, ctrl, shift or alt key, not
  `defaultPrevented`). Other clicks are left to the browser. Enter works because it is a link.
- `PageNav({ page, go })`: `<nav aria-label="Pages">` with a `<ul>` of one `PageLink` per `PAGES` entry, the current one marked.
- When `page` changes after the first render, by any route, focus the link of the new page with
  `focus({ preventScroll: true })`. This stops focus being lost in a page that was just hidden. Nothing takes focus on first
  render, also under `StrictMode` (compare with a ref holding the last page; don't use a "first run" flag).

### `packages/web/src/App.tsx`

- `App` calls `usePage()`. `<header>` holds the only `<h1>` (the app name, unchanged) and `<PageNav>`, in every state: locked,
  loading, error and loaded.
- `Dashboard` also gets `page` and `go`. It renders `dataNote` once, above the pages, when there is data (so it shows on all
  three), then **all three pages, always mounted**, each `<div data-page={id} hidden={page !== id}>`. Hiding instead of
  unmounting is what keeps the chat, form text, search, chosen files and polling. Never mount a page conditionally or key it by
  `page`. `SaveStatus` stays after them, on every page.

| Page | With data | No accounts and no transactions |
|---|---|---|
| Home | Receipts, Accounts, Spending limit | `section.empty-state`: `<h2>No accounts yet</h2>`, `<p>{emptyStateText(dataSet)}</p>` (unchanged texts), then a `<p>` with a `PageLink` to Account: `Connect a bank on the Account page` in sandbox and production, `Import a statement on the Account page` in sample |
| Analysis | Chat, Cash flow, Forecast, Debt payoff, Spending, Cost cuts, Charts, Metrics, Plans, Rules, Categories, Transactions, Export | `section.empty-state`: `<h2>Nothing to analyze yet</h2>`, `<p>This page fills in once you have an account.</p>`, `<p>` with a `PageLink` `Go to the Account page` |
| Account | Banks (only if `usesPlaid`), Email, Import | the same |

Section props don't change, except for the chat.

### `packages/web/src/ChatSection.tsx`

A hidden box has no height, so text that arrives while Analysis is hidden can't scroll the log. `ChatSection` and `ChatLog` get
`visible?: boolean` (default `true`); `Dashboard` passes `page === "analysis"`. In `ChatLog`, `handleScroll` does nothing while not
visible, and the layout effect depends on `[messages, visible]` and sets `scrollTop` only while visible. So returning shows the newest
text if the log was at its end before.

### `packages/web/src/styles.css`

The nav list is a wrapping flex row without bullets. Links are at least 44px high, have a visible `:focus-visible` outline, and the
current one is marked by more than color (weight and a bottom border). Works in light and dark. Give the page `div`s no `display`
rule, which would defeat `hidden`. No inline styles (the CSP blocks them).

### Docs

README: a short "Pages" section (what is on each, and that a page opened in a new tab may need the launch link), and every place
that says where a section is, including "at the bottom of the dashboard" (Export, Import). `docs/architecture.md`: the page
addresses, the always-mounted rule and why. `agent/AGENTS.md`: "Banks" and "Email" are on the Account page; keep the phrases
existing tests check. MCP tool descriptions stay as they are: their section names are still right.

## Acceptance criteria

- **AC1** `npm test` exits 0, with no new dependency and no zod in the web bundle.
- **AC2** `GET` and `HEAD` of `/analysis` and `/account`, also with a query, answer 200 like `/`: same body, type and security headers.
  `/analysis/`, `/Analysis`, `/analysis/x` and `/nope` are 404, `POST /analysis` is 405, a wrong Host is 403. `build.test.ts` checks
  that the real build is served at all three addresses with absolute asset paths.
- **AC3** Starting at each address shows that page, with its nav link the only one with `aria-current="page"`, and its title.
- **AC4** With data, the visible `h2`s of each page are exactly those in the table, in order, and every section is in exactly one page.
  The data note appears once and is visible on all three pages.
- **AC5** Clicking a link changes the page, address and title without reloading or requesting `/api/overview` again. Back and
  forward (`popstate`) do too. Clicking the current page adds no history entry. Ctrl, meta, shift, alt and middle clicks are not
  intercepted.
- **AC6** `/analysis#token=<64 hex>` stores the token, leaves `/analysis` in the address and shows Analysis. A new link pasted into an
  open tab works on every page. After moving between pages and back, no address contains a token.
- **AC7** After leaving and returning, these are kept: the conversation and a half-typed message, the transaction search, an open
  budget edit, a half-filled email form and a chosen statement. A reply that arrives while another page is shown is there on return,
  and sending, leaving and returning starts no second conversation.
- **AC8** `ChatLog`, with mocked sizes: new messages while not visible don't set `scrollTop`; on becoming visible it goes to the end if
  it was at the end before, and otherwise doesn't move.
- **AC9** With no accounts, Home and Analysis show the texts above for `sample`, `sandbox` and `production`, and their links open
  Account. When the first accounts arrive, the page doesn't change and text typed on Account is kept.
- **AC10** The nav is shown while locked, loading and after an error, and works there.
- **AC11** After a page change by nav, Home's pointer or back, focus is on the new page's nav link; on first render it is on the body.
  Hidden sections can't be reached by role or Tab.
- **AC12** At 320px wide no page scrolls sideways and all three links are visible. Checked in a browser, with the keyboard too.
- **AC13** The docs contain what is listed under Docs.

Existing tests that render `App` are changed only to open the page they test, or where AC4 and AC9 change what is expected (the
heading list in `App.test.tsx`, and the chat being first on Analysis rather than the note's next sibling in `chat.test.tsx`).
jsdom has no `scrollTo`, so tests stub it, and each test resets the address to `/`.

## Test command

`npm test`

## Assumptions

- **Addresses are `/`, `/analysis` and `/account`**, not `#` addresses, because the hash carries the launch token.
- **"Changing page" is moving inside the open tab**: links, back and forward. A reload keeps the page and the conversation (the server
  holds it) but loses unsaved form text, as today.
- **Sections keep their current order within a page**, so the chat stays first on Analysis and isn't under the transaction list.
- **The data note and the save line are not sections**: both show on every page, so made-up data is never mistaken for real.
- **Home's pointer differs in sample mode**, where no bank can be connected: it points to the statement import, and the
  `npm run sample-data` text stays.
- **Focus goes to the nav link of the new page**, one rule for every way of changing page, so a screen reader also announces it.
- **A new tab asks for the launch link** if the browser doesn't copy session storage. Storing the token more widely is not worth it.
- **Bank problems show only on Account**, such as a needed sign-in, because each section is on one page. Home doesn't repeat them.
- **An unknown address is a 404** from the server, not a redirect to Home.
