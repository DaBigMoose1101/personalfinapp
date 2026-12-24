VERDICT: PASS

**Required changes**

None.

Round 1 points, both addressed:

1. Unknown-account crash: fixed. `otherSpending` now uses `account?.type`, and the test "counts spending on an account that is no longer listed" covers a charge and a refund on a removed account. The forecast tests pass (6 files, 79 tests).
2. Long bank names (suggestion): addressed with the `name-cell` wrapping class on the name cells of both new tables. Checked in the code and CSS only, not in a browser.

**Suggestions**

None.
