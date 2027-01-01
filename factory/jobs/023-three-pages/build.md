# 023: Three pages

## Summary
The dashboard is now Home (`/`), Analysis (`/analysis`) and Account (`/account`), all always mounted and hidden when not
shown. New: `shared/src/pages.ts` (export `./pages`), `web/src/page.ts`, `web/src/PageNav.tsx`. Changed:
`server/src/static.ts`, `web/src/App.tsx` (new `EmptyPage` helper), `web/src/ChatSection.tsx` (`visible`),
`web/src/styles.css`, README.md, docs/architecture.md, agent/AGENTS.md. No new dependency, no API change.
Branch `factory/023-three-pages`, markers left in.

## Functions
| id | file | owner | security-sensitive |
|---|---|---|---|
| page-at | shared/src/pages.ts | qwen | yes (request path, via PAGES matching in the browser) |
| resolve-static-path | server/src/static.ts | qwen | yes (request path to file path) |
| use-page | web/src/page.ts | qwen | no |
| page-link | web/src/PageNav.tsx | qwen | no |
| page-nav | web/src/PageNav.tsx | qwen | no |
| chat-log | web/src/ChatSection.tsx | qwen (1 patch) | yes (renders agent text) |
| chat-section | web/src/ChatSection.tsx | qwen | yes (sends user text to the agent) |
| empty-page | web/src/App.tsx | qwen | no |
| dashboard | web/src/App.tsx | qwen | no |
| app | web/src/App.tsx | qwen | yes (holds the token, locked state) |

## Acceptance criteria
| AC | Met | Shown by |
|---|---|---|
| AC1 | yes | `npm test` exit 0; `bundle.test.ts` (no zod); no dependency added |
| AC2 | yes | `server.test.ts` "page addresses", `static.test.ts`, `web/src/build.test.ts` |
| AC3 | yes | `pages-app.test.tsx` "addresses" |
| AC4 | yes | `pages-app.test.tsx` "sections" |
| AC5 | yes | `pages-app.test.tsx` "moving", `page.test.tsx`, `PageNav.test.tsx` |
| AC6 | yes | `main-pages.test.tsx` |
| AC7 | yes | `pages-app.test.tsx` "what is kept" |
| AC8 | yes | `chat.test.tsx` "ChatLog while its page is hidden" |
| AC9 | yes | `pages-app.test.tsx` "no accounts" |
| AC10 | yes | `pages-app.test.tsx` "the nav without data" |
| AC11 | yes | `pages-app.test.tsx` "focus and hidden pages", `PageNav.test.tsx`; Tab order in hidden pages is not testable in jsdom, but `hidden` removes it |
| AC12 | yes | Headless Firefox, built app with sample data, 320px: no sideways overflow on any page, three links visible and 44px high, Tab and Enter move between pages with a visible outline, back and reload keep the page; light and dark screenshots looked right |
| AC13 | yes | README "Pages" and section locations, docs/architecture.md, agent/AGENTS.md (read by eye, no test) |

## Tests
`npm test` (type check and vitest): 140 files, 3600 tests passed, exit 0. `npm run build` succeeds. The repo has no linter.
Before implementation 259 tests failed against the stubs and the type check passed.

## Notes
- Existing tests were changed to open the page they test, stub `scrollTo` and reset the address. Expectations changed only
  where the spec moves things: the heading lists in `App.test.tsx` and `changes.test.tsx`, the chat position in
  `chat.test.tsx`, and the Banks position in `banks.test.tsx` (first child of the Account page, not of `main`). Headings on
  a hidden page are now looked up with `hidden: true`.
- Mistakes in my new tests, fixed after the first run: the fixture had no spending, so that heading never showed, and
  `StrictMode` loads the overview twice on mount, so load counts are now taken after opening.
- In the sample-data run, Home had no "Receipts to review" (nothing was waiting), which is expected.

## Review responses
None yet.

## Qwen
10 functions: 9 passed first try, 1 patched once (`chat-log` scrolled handling ignored `visible`), 0 fell back to Claude.
