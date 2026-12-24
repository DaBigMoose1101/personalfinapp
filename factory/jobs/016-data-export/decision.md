APPROVE

The export feature matches the spec, all checks pass, and nothing in it needs a person's decision:
no data migration, no change to authentication or encryption, no money moved, no new third party.
The agent can write unencrypted export files without approval. The spec states this openly. The
files stay on this computer in a user-only folder, have fixed names, and the agent's reply holds
no financial data or full path.

## Qwen
27 functions: 22 passed first try, 5 passed after patches, no Claude fallbacks. `functions.json` agrees.

## Checks
1. **Reviews: pass.** All four files in `round-2/` start with `VERDICT: PASS`. The one round 1 change (spacing) is in.
2. **Tests: pass.** `npm test` exited 0 with 108 files and 2264 tests passed. The worktree is clean.
3. **Acceptance criteria: met.** I read the code and tests for AC1 to AC12.
   - Edits to existing tests are limited to the tool count, `exportsDir` and the new section.
   - No dependency was added.
   - I also exported the 712 sample transactions to `.xlsx`. Python's `zipfile` found no bad CRC, and all six parts parse as XML.
4. **Merge: clean.** `merge-tree` exited 0, and `main` has not moved since the branch point.
5. **Scope: pass.** Nothing in the diff goes beyond the spec. The small CSS rules support the new section.

## Known and accepted
- No `.xlsx` has been opened in Excel or LibreOffice. The spec leaves that as a manual check.
- Nothing was checked visually in a browser.
- Excel would decode a literal `_xHHHH_` in text, which changes how it looks but can't create a formula.
- Optional follow-ups from the reviews: an always-present status region for screen readers, `try`/`finally`
  around the download, and masking tests for merchant and institution.
