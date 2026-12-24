VERDICT: PASS

## Required changes

None.

## Suggestions

None.

## What was checked

- **Authorization:** `/api/agent/propose-metric` and `/api/agent/metrics` open only with the agent's token; add, approve, reject and remove only with the dashboard's. The agent path only writes under `proposals/`. HTTP tests cover the other side's token, no token, Host, Origin, method and size.
- **Paths and ids:** ids must be UUIDs at the route, and are then matched against listed files. `writeMetric` and `deleteMetric` also check the id before touching the disk. Approve and reject only accept proposals of kind `metric`, and the budget, goal and rule routes refuse them. Tests cover these.
- **Approval:** a changed suggestion gets a new id, so a stale Approve click gets a 404 rather than approving a definition the user did not see.
- **Input and errors:** schemas are strict and there is no executable text. Error replies name only a schema field or a fixed message, and damaged files are named without their contents.
- **Limits:** the 20-name limit is checked inside the queue, and a test sends thirty suggestions in parallel.
- **Untrusted text:** metric and merchant names reach the agent only inside `untrusted`. The dashboard renders them as React text and attributes, with no HTML injection. Sums by merchant or category use a `Map`, and labels are read with `Object.hasOwn`.
- **Secrets and dependencies:** no new dependencies, logging or secrets. Fixtures are synthetic. The new tool names are in the agent's exact-name permission list.
- **Tests run:** `npx vitest run metric agent-restrictions bundle`: 9 files, 144 tests passed. The full suite was not run.
