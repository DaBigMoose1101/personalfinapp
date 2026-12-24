VERDICT: PASS

## Required changes

None.

## Suggestions

1. `packages/shared/src/schemas.ts` (`goalNameSchema`): category names must be in NFC form, goal names need not be. An
   agent copying bank text could suggest a goal that looks identical to an approved one ("Café" in NFC and NFD) but is
   a different key, so the dashboard would not say it replaces anything. Also requiring `value.normalize("NFC") === value`
   would close this. Low impact: nothing is overwritten, and the user can remove the extra goal.

## What was checked

- **Authorization:** the approve, reject and remove routes are outside `/api/agent/`, so they need the dashboard token.
  The two propose routes and the plans report need the agent's. HTTP tests try the other side's token, a wrong one and none
  on all eight routes, and check that no file changes.
- **Approval can't be bypassed:** the propose functions write only proposal files. Approval takes the category or name from
  the stored proposal and the amount and date from the user's request. A replaced suggestion has a new id, so approving
  a stale one gives 404.
- **Paths:** ids must be UUIDs, are matched against the directory listing before use, and are checked again in
  `writeProposal` and `deleteProposal`. Wrong kinds, unknown ids and `../rules` are tested to touch no file.
- **Object keys:** `__proto__` is refused for goal and category names; lookups use `Object.hasOwn`. `constructor` works as
  a goal name and is tested.
- **Input:** strict schemas, linear-time amount parsing capped at 20 characters by the schemas, existing body limit, and at
  most 20 goal names. Goal names with control or bidirectional characters or long digit runs are refused.
- **Leaks:** input errors name only the field, damaged-file errors only the file. No new logging, secrets or real
  financial data in fixtures.
- **Dashboard:** names are rendered only as React text, with tests for hostile goal names. Goal names reach the agent
  marked `untrusted`.
- **MCP and chat permissions:** the tool list gains only the three specified names; none can approve, reject or remove.
- **Dependencies:** none added.

All 22 generated function bodies were read. The plan, money, dashboard plan and MCP tests were run (239 passed); the full
suite was not rerun for this review.
