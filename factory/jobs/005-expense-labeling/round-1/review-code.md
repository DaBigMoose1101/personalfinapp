VERDICT: CHANGES

`npm test`: 41 files, 826 tests passed, type check clean. The findings below were reproduced
in a scratch copy of the branch; the worktree was not edited.

## Required changes

1. `packages/web/src/SpendingSection.tsx:34-43` (`spending-section`): the page crashes when
   the chosen month leaves the list. `setMonth(...)` during render does not stop the current
   run of the function, so `selected` is `undefined` and `selected.total` (line 62) throws
   `TypeError: Cannot read properties of undefined (reading 'total')`. With no error boundary,
   the whole dashboard goes blank. To reproduce: render with months `2026-12` and `2026-11`,
   choose `2026-11`, rerender with only `2026-12`. In the app this needs the data set to lose a
   month between two replies (for example `npm run sample-data` run later, then any change in
   the open page). The contract says the newest month is shown instead.
   Fix: derive it, `const selected = spending.find((s) => s.month === month) ?? spending[0]!;`,
   use `selected.month` as the select's value, and remove the `setMonth` in render. Also move
   the `spending.length === 0` return (line 26) below `useState`, since a hook after an early
   return breaks the rules of hooks. Add a test for the dropped month; none covers it now.

2. `packages/web/src/RulesSection.tsx:43-96` (`rules-section`): the two `<section>` elements
   are pushed into an array without `key`. React logs `Each child in a list should have a
   unique "key" prop ... <RulesSection>`. They are also matched by position, so when the last
   suggestion is approved or rejected, "Your rules" takes over the suggestion section's DOM
   node and its own list is remounted.
   Fix: drop the `elements` array and return
   `<>{proposals.length > 0 && <section>...</section>}{rules.length > 0 && <section>...</section>}</>`,
   which keeps each section in a fixed position.

## Suggestions

- `packages/server/src/storage.ts:351` (`list-proposal-ids`): the UUID pattern is written out
  again instead of being built from `PROPOSAL_ID`. Stripping `.json` and testing with
  `PROPOSAL_ID` keeps one definition.
- `packages/server/src/storage.ts:383` (`list-rule-proposals`): because of `.nullable()`, a
  proposal file holding the text `null` is skipped silently, not reported as damaged. The
  contract allows this schema; it only matters for a hand-edited file.
- `packages/server/src/overview.ts` (`read-overview`): `ruleEffect` runs `effectiveLabels`
  twice per rule just to get `matching`. Counting cleaned merchants once would avoid work that
  grows with rules times transactions on every load and save.
- `packages/web/src/RulesSection.tsx`: `String(p.merchant)` and `String(r.merchant)` convert
  values that are already strings.
- `packages/server/src/server.ts` (`respond-to-change`): `isAgentPath` is also false for an
  agent path when there is no agent token. The behaviour is right, but the name misleads.

## Checked, no problem found

Label order and `ruleEffect` counts, the change queue (a failed task does not block the next),
proposal replace order, id validation before any path is built, token choice per route, body
limit, error replies not echoing input, and the MCP POST path. Money stays integer cents or
`formatCents` strings.
