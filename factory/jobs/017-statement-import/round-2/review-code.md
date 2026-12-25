VERDICT: CHANGES

`npm test` in the worktree: exit 0, 113 files, 2480 tests passed.

All seven required changes from round 1 are fixed, each with a test: bad balance on an existing account, flipping an
unticked duplicate, the file input remounting, `choose(null)`, misplaced `$`, `CR`/`DR` in descriptions, and
`removeImport` dropping unrelated accounts. One new problem came in with the rework.

## Required changes

1. `packages/web/src/ImportSection.tsx` (past-imports, the start of `PastImports`). `if (imports.length === 0) return null;`
   comes before the two `useState` calls, so the component runs a different number of hooks with and without imports.
   This breaks the Rules of Hooks and the function's own contract ("Call the hooks before returning null"). It does not
   crash today, only because no hook at all runs before the return; any hook later added above that line would make
   removing the last import throw. The repo has no linter to catch it.
   Fix: move the two `useState` lines above the `return null`. No new test is needed.

## Suggestions

- `PastImports`: `cancelled` is never cleared. After Cancel on import A, clicking Remove on A and then on B remounts
  A's "Remove" button with `autoFocus`, which can take focus from B's Cancel. Calling `setCancelled(null)` when asking
  fixes it.
- `statement.ts` (`parseStatementAmount`): `dollarUsed` is set and never read, and the `before`/`trimmedBefore` lines
  only repeat what the `amountPart` line does. Both can go.
- `import-form.ts` (`saveRequest`, existing account): `balanceCents` is called twice with a redundant ternary. One
  `const bc = trimmed ? balanceCents(...) : null`, then the error check, is enough.
