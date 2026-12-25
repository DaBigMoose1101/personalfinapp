# Rework after round 2

Decided by the orchestrator under the user's delegation. Keep this round small.

1. Fix the required change in `round-2/review-ui.md`: space between "Show more" and "Import <n> transactions".
2. Fix the required change in `round-2/review-code.md`: in `PastImports`, call the hooks before the early return.
3. Remove the unused `dollarUsed` in `parseStatementAmount` (suggestion 3 in `round-2/review-security.md`).

Leave the other suggestions alone.
