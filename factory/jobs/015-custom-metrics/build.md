# 015: Custom metrics

## Summary
- Definition and tool inputs: packages/shared/src/schemas.ts, agent-inputs.ts. Calculation: new packages/shared/src/metrics.ts (exported as ./metrics). Overview types and tool names.
- Server: new metrics.ts; metric files in storage.ts; five POST routes (change-api.ts), GET /api/agent/metrics (agent-api.ts); overview lists; sample data clears metrics.
- MCP: propose_metric and get_metrics (nineteen tools). Dashboard: MetricsSection.tsx after Charts; chat phrases.
- Docs: README.md, docs/architecture.md, agent/AGENTS.md.
- One-line wiring into existing functions (readOverview, readAgentReport's branch, applyChange, createMcpServer, writeSampleData, App) and config (schemas, tool descriptions) was written by Claude, not Qwen.
- One small addition not named in the spec: a saved category or merchant metric with data months but no groups shows "Nothing to show for this period.", as charts do.

## Functions
| id | file | owner | security-sensitive | patches |
|---|---|---|---|---|
| allowed-groupings | packages/shared/src/metrics.ts | qwen | no | 0 |
| format-metric-value | packages/shared/src/metrics.ts | qwen | no | 0 |
| metric-period | packages/shared/src/metrics.ts | qwen | no | 0 |
| metric-contributions | packages/shared/src/metrics.ts | qwen | no | 0 |
| ratio-divisor | packages/shared/src/metrics.ts | qwen | no | 0 |
| check-metric-fields | packages/shared/src/schemas.ts | qwen | yes | 0 |
| metric-value | packages/shared/src/metrics.ts | qwen | no | 0 |
| month-rows | packages/shared/src/metrics.ts | qwen | no | 1 |
| group-rows | packages/shared/src/metrics.ts | qwen | no | 1 |
| metric-result | packages/shared/src/metrics.ts | qwen | no | 1 |
| list-metric-ids | packages/server/src/storage.ts | qwen | yes | 0 |
| list-metrics | packages/server/src/storage.ts | qwen | yes | 0 |
| write-metric | packages/server/src/storage.ts | qwen | yes | 0 |
| delete-metric | packages/server/src/storage.ts | qwen | yes | 0 |
| same-metric-spec | packages/server/src/metrics.ts | qwen | no | 0 |
| sort-metrics | packages/server/src/metrics.ts | qwen | no | 0 |
| check-metric-filters | packages/server/src/metrics.ts | qwen | yes | 0 |
| check-metric-limit | packages/server/src/metrics.ts | qwen | yes | 0 |
| propose-metric | packages/server/src/metrics.ts | qwen | yes | 1 |
| add-metric | packages/server/src/metrics.ts | qwen | yes | 1 |
| approve-metric | packages/server/src/metrics.ts | qwen | yes | 1 |
| reject-metric | packages/server/src/metrics.ts | qwen | yes | 0 |
| remove-metric | packages/server/src/metrics.ts | qwen | yes | 0 |
| read-metrics | packages/server/src/metrics.ts | qwen | no | 1 |
| metric-report-entry | packages/server/src/metrics.ts | qwen | yes | 0 |
| metrics-report | packages/server/src/metrics.ts | qwen | yes | 0 |
| clear-metrics | packages/server/src/sample.ts | qwen | yes | 0 |
| apply-metric-change | packages/server/src/change-api.ts | qwen | yes | 0 |
| register-metric-tools | packages/mcp/src/server.ts | qwen | yes | 0 |
| metric-summary | packages/web/src/MetricsSection.tsx | qwen | no | 2 |
| metric-value-text | packages/web/src/MetricsSection.tsx | qwen | no | 0 |
| metric-result-view | packages/web/src/MetricsSection.tsx | qwen | yes | 1 |
| metric-card | packages/web/src/MetricsSection.tsx | qwen | no | 0 |
| metric-suggestion | packages/web/src/MetricsSection.tsx | qwen | no | 0 |
| metrics-section | packages/web/src/MetricsSection.tsx | qwen | no | 0 |
| metric-form | packages/web/src/MetricsSection.tsx | qwen | yes | 1 |

## Acceptance criteria
| AC | status | shown by |
|---|---|---|
| AC1 | met | `npm test`: type check clean, 2164 tests pass. Existing tests changed only for the tool count (including the new tool's arguments in the "app is stopped" loop), the two overview fields, and the new section's heading in three heading-order checks (App, changes, plans) |
| AC2 | met | packages/shared/src/metric-schema.test.ts |
| AC3 | met | metrics.test.ts (shared), "the example data" |
| AC4 | met | packages/shared/src/metrics.test.ts; sample-data month check in packages/server/src/metrics.test.ts |
| AC5 | met | packages/server/src/metrics.test.ts |
| AC6 | met | server metrics.test.ts, metric-storage.test.ts, metrics-http.test.ts |
| AC7 | met | packages/server/src/metrics-http.test.ts |
| AC8 | met | packages/mcp/src/metrics.test.ts; agent-restrictions.test.ts passes with AGENT_TOOL_NAMES at nineteen |
| AC9 | met | packages/web/src/metrics.test.tsx |
| AC10 | met | metric-storage.test.ts (sample data clears metrics, sample set only); bundle.test.ts; all new tests use temporary directories |
| AC11 | met | README.md, docs/architecture.md, agent/AGENTS.md (read them; no test) |

## Tests
`npm test` in the worktree: type check clean; 101 test files, 2165 tests passed. There is no linter script in the repo, so none was run.

Test edits made after the skeleton commit (my omissions): propose_metric arguments in mcp/src/server.test.ts "says when the app is stopped"; the heading order in web/src/changes.test.tsx and plans.test.tsx.

## Review responses
### Round 1
| required change | from | done |
|---|---|---|
| Paragraph nested in a paragraph for a grouped metric with no groups | code, UI, UX | Added a failing test in metrics.test.tsx, then Qwen patched metric-result-view to return two sibling paragraphs |
| Dead code and model comments in groupRows | code | Qwen patch removed them; no behavior change, so no new test |
| Approve and Reject touching | UI, UX | `.chart-card > button + button { margin-left: 0.5rem; }` in styles.css (written by Claude; no test, jsdom has no layout) |

Security review passed. Optional suggestions were not taken.

## Qwen
36 functions, all by Qwen, none fell back to Claude. 26 needed no patch; 10 were patched (month-rows, metric-result, propose-metric, add-metric, approve-metric, read-metrics, metric-summary, metric-form), metric-summary twice; in round 1, group-rows and metric-result-view were also patched. Several briefs had to be split or rerun because the model hit its turn or 32k context limit (add-metric, the second server batch, both MetricsSection batches).
