# Rework after round 2

Decided by the orchestrator under the user's delegation.

1. Required (round-2/review-code.md): in `planBody`, a `multipart/alternative` must count the attachments of all its
   branches, not only the chosen one. Add a test.
2. Also fix (security, rounds 1 and 2): if an inbox is removed while a reconnect of the same address is still signing in,
   the reconnect must not save the inbox or its password again. Add a test.

Nothing else: leave the other open suggestions.
