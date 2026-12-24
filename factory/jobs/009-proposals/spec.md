# 009: Budget and goal proposals

## Goal

The user asks the agent for a budget or a savings goal. The agent's suggestion appears in the open dashboard, where
the user approves it, edits it and then approves, or rejects it. Nothing takes effect without the user, and the agent
can read the plans back.

## Scope

**In:** monthly budgets per category; savings goals (name, amount, optional date); `propose_budget`, `propose_goal`
and `get_plans` tools; approve, edit and reject in the dashboard; lists of approved budgets and goals, with Remove;
what was spent against each budget in the newest month; docs.

**Out:** creating a budget or goal by hand, or editing an approved one; goal progress, or linking a goal to an account;
total, weekly or per-merchant budgets; alerts; metric and cost-cutting proposals; changes to how rule suggestions work.

## Approach

Keep the conventions: ESM, `.ts` import extensions, tests beside the code, no new dependencies, no zod in the web
bundle, no inline styles. Sort with plain `<`. Look up record keys with `Object.hasOwn` and copy records with
`Object.fromEntries`. Money is stored in cents; amounts are typed and sent as dollar text.

### `packages/shared/src`

- **`money.ts`**: `MAX_PLAN_CENTS = 1_000_000_000` and `parseDollars(text: string): number | null`. Trims, then accepts
  an optional `$`, digits (plain or with correct thousands commas) and optionally `.` with 1 or 2 digits. `"450"`,
  `"$1,234.5"` and `"0.01"` give 45000, 123450 and 1. Anything else gives null: a sign, `"1,23"`, `"1.234"`, `".5"`,
  `"5."`, `"1e3"`, empty text, or a result below 1 or above `MAX_PLAN_CENTS`. Integer arithmetic only.
- **`schemas.ts`** (all objects strict):
  - `budgetCategorySchema`: `categorySchema`, but not `income`, `transfer`, `card_payment` or `loan_payment`.
  - `goalNameSchema`: 1 to 60 characters, `cleanBankText(name) === name`, not `"__proto__"`.
  - `planCents`: integer, 1 to `MAX_PLAN_CENTS`. `Goal` is `{ targetCents: planCents, targetDate: date | null }`.
  - `budgetsSchema`: record of budget category to `planCents`. `goalsSchema`: record of goal name to `Goal`.
  - `budgetProposalSchema`: `{ kind: "budget", category, limitCents }`. `goalProposalSchema`:
    `{ kind: "goal", name, targetCents, targetDate }`. `proposalSchema`: the union of these and `ruleProposalSchema`,
    discriminated by `kind`; type `Proposal`.
- **`plans.ts`** (new, in `exports`, pure, no zod): `MAX_GOALS = 20` and
  `spentByCategory(data: DataSet, month: string | null): Map<string, number>`: the sum of `flowOf(...).outCents` per
  labeled category over that `YYYY-MM`. Unlabeled transactions and those contributing 0 are skipped, refunds can make a
  sum negative, null gives an empty map, and no value is `-0`.
- **`agent-inputs.ts`**: a `dollars` field is a string of at most 20 characters that `parseDollars` accepts. Use
  `refine`, not `transform`, so the MCP JSON Schema still works; the server converts it.

  | Schema | Fields |
  |---|---|
  | `proposeBudgetInput` | `category` (`budgetCategorySchema`), `monthlyLimit` (dollars) |
  | `proposeGoalInput` | `name`, `targetAmount` (dollars), `targetDate` (optional date) |
  | `plansInput` | none |
  | `approveBudgetInput` | `id` (UUID), `monthlyLimit` (dollars) |
  | `approveGoalInput` | `id` (UUID), `targetAmount` (dollars), `targetDate` (date or null, required) |
  | `removeBudgetInput` | `category` |
  | `removeGoalInput` | `name` |

- **`agent-tools.ts`**: add the three names, thirteen in total. The chat's permission check uses this list.
- **`overview.ts`**: `Overview` gains these lists, budgets sorted by category and goals by name:

  ```ts
  budgets: { category: Category; limitCents: number; spentCents: number }[];
  goals: { name: string; targetCents: number; targetDate: string | null }[];
  budgetProposals: { id: string; category: Category; limitCents: number; spentCents: number;
                     currentLimitCents: number | null }[];
  goalProposals: { id: string; name: string; targetCents: number; targetDate: string | null;
                   current: { targetCents: number; targetDate: string | null } | null }[];
  ```

  `spentCents` covers the newest month, `cashFlow[0]?.month ?? null`, and is 0 where nothing matches.
  `currentLimitCents` and `current` are the approved plan that approval would replace, or null.

### `packages/server/src`

- **`storage.ts`**: `BUDGETS_FILE` (`budgets.json`) and `GOALS_FILE` (`goals.json`), both empty as `{}`. Add
  `listProposals(dir): Promise<{ id: string; proposal: Proposal }[]>`, with the documented rules of `listRuleProposals`
  and `proposalSchema`. `listRuleProposals` becomes a filter over it. Rename `writeRuleProposal` to `writeProposal`
  (taking any `Proposal`) and `deleteRuleProposal` to `deleteProposal`, and update their callers and tests.
- **`plans.ts`** (new): every change runs inside `enqueue`; expected failures throw `ChangeError` with nothing written.
  Export `NO_PROPOSAL` from `labeling.ts` and reuse it with `NO_CATEGORY`. Where `today: string` appears, it defaults to
  `localDate(new Date())` from `sample.ts`.
  - `proposeBudget(dir, input): Promise<{ status: "waiting for the user's approval"; proposalId: string }>`. In order:
    category neither built in nor in `CATEGORIES_FILE`: 400 `NO_CATEGORY`; the approved budget already has this limit:
    400 `That budget already exists.`; an identical proposal is waiting: return its id and write nothing. Else write it
    under `randomUUID()`, and only then delete other waiting budget proposals for that category.
  - `proposeGoal(dir, input, today?)`: same result type. In order: `targetDate` given and `<= today`: 400
    `The target date must be in the future.`; the approved goal has the same amount and date: 400
    `That goal already exists.`; an identical proposal is waiting: return its id; the name is new, and the distinct
    names of approved goals and waiting goal proposals already number `MAX_GOALS`: 400
    `There are already 20 goals, counting suggestions, which is the most allowed.` Else write and replace as above, by
    name. An omitted date is stored as null.
  - `approveBudget(dir, input)` and `approveGoal(dir, input, today?)`, both `Promise<void>`: find `id` in
    `listProposals` with the matching kind, else 404 `NO_PROPOSAL`; for a goal, check the date as above (400); write the
    category or name **from the proposal** with the amount and date **from the input**, adding or replacing that entry;
    then delete the proposal.
  - `rejectPlan(dir, id)`: a waiting budget or goal proposal is deleted; anything else, a rule's id included, is 404
    `NO_PROPOSAL`.
  - `removeBudget(dir, category)` and `removeGoal(dir, name)`: unknown: 404 `That budget no longer exists.` or
    `That goal no longer exists.`
  - `plansReport(dir)`, read-only, amounts from `formatCents`, `left` being limit minus spent (negative when over), and
    `month` null without data:

    ```ts
    { month: string | null,
      budgets: { category, monthlyLimit, spent, left }[],
      goals: { targetAmount, targetDate, untrusted: { name } }[],
      waiting: { budgets: { category, monthlyLimit }[],
                 goals: { targetAmount, targetDate, untrusted: { name } }[] } }
    ```

- **Routes**, with the existing order of checks, limits, headers and error forms:

  | Route | Token | 200 reply |
  |---|---|---|
  | `POST /api/agent/propose-budget`, `/api/agent/propose-goal` | agent | the function's result |
  | `GET /api/agent/plans` | agent | `plansReport` |
  | `POST /api/budgets/approve`, `/api/goals/approve` | dashboard | the new `Overview` |
  | `POST /api/plans/reject` (`proposalIdInput`) | dashboard | the new `Overview` |
  | `POST /api/budgets/remove`, `/api/goals/remove` | dashboard | the new `Overview` |

- **`overview.ts`**: `readOverview` fills in the four lists, using effective labels for `spentCents`.
- **`sample.ts`**: `writeSampleData` also writes both files as `{}`. It already deletes every kind of proposal.

### `packages/mcp/src/server.ts` and `agent/`

`get_plans` has `readOnlyHint: true`; the other two use `CHANGES`. Descriptions and `INSTRUCTIONS` say: call `get_plans`
before suggesting; base a budget on several full months from `get_money_flow`; amounts are dollar text such as
`"450.00"`; a suggestion does nothing until the user approves it in the dashboard, who may change it, so never say it is
in effect; suggesting the same category or goal name replaces the waiting suggestion, and approval replaces the current
plan. `agent/AGENTS.md` gets one line saying budgets and goals are only suggestions until the user approves them.

### `packages/web/src`

- **`PlansSection.tsx`**, between `ChartsSection` and `RulesSection`; props are the four lists, `month: string | null`
  (`overview.cashFlow[0]?.month ?? null`), `saving` and `onChange`. Null if all four lists are empty. Otherwise up to
  three sections, each only when it has items:
  - `Suggested budgets and goals`: budgets, then goals, one `<li>` each, keyed by id.
    - Text: `Spend at most $450.00 a month on Dining`, or `Save $5,000.00 for Vacation by Jun 1, 2027` (no `by ...`
      without a date).
    - Notes: for a budget, `Spent $120.00 in December 2026.` if there is a month; when a plan would be replaced,
      `Replaces your current limit of $400.00.` or `Replaces your current goal of $4,000.00 by Jun 1, 2027.`
    - Buttons `Approve`, `Edit` and `Reject`, with names such as `Approve budget for Dining` and `Reject goal Vacation`.
      Approve sends the values shown.
    - `Edit` swaps the buttons for a form holding the current values: `Monthly limit`, or `Target amount` and
      `Target date (optional)` (`type="date"`, empty means null), with `Approve with changes` and `Cancel`. Category and
      name can't be edited. Focus moves to the first field, and back to `Edit` on Cancel, which drops the edits.
    - If `parseDollars` refuses the amount, show `Enter an amount from $0.01 to $10,000,000.00.` with `role="alert"`,
      linked to the field, and send nothing. After a server error the form keeps what was typed. A live update doesn't
      close an open form unless that suggestion is gone.
  - `Your budgets`: a table named `Your budgets` with Category, Monthly limit, Spent, Left and Remove, and a note naming
    the month. When over, Left reads `$20.00 over`, not a color alone.
  - `Your goals`: name, amount, date if any, and Remove.
  - While `saving`, buttons get `aria-disabled="true"` and do nothing. Names are only ever React text.
- **`ChatSection.tsx`** phrases: `Looked at your budgets and goals`, `Suggested a budget`, `Suggested a goal`.

### Docs

README: a "Budgets and goals" part, thirteen tools, and that `npm run sample-data` clears budgets and goals.
`docs/architecture.md`: both file formats, the two proposal kinds, the thirteen tool names in the permission rule, and
that the agent's token can suggest budgets and goals but not approve, reject or remove them.

## Acceptance criteria

- **AC1** `npm test` exits 0. Existing tests change only for the renames, the tool count and the new overview fields.
- **AC2** `parseDollars` tests cover every example above and both limits. Schema tests cover each limit, the four refused
  categories, unknown keys and all three proposal kinds.
- **AC3** `spentByCategory` tests cover refunds, unlabeled and transfer transactions, another month, a category named
  `constructor`, and null. For `generateSampleData("2026-12-22")` and its newest month, it equals that month's
  `spendingByMonth` groups without the unlabeled one.
- **AC4** `proposeBudget` and `proposeGoal` tests cover each case in order, with nothing written on failure. A proposal
  never changes `budgets.json` or `goals.json`. Thirty parallel goals with different names leave exactly 20 proposals.
- **AC5** Approving unchanged and with edits stores the right values, replaces an existing entry, keeps the others and
  deletes the proposal. A past date is refused and the suggestion stays. Reject and both removes work.
- **AC6** An id of the wrong kind, an unknown id and `../rules` are refused and touch no file. A rule id sent to
  `/api/plans/reject`, or a budget id sent to `/api/rules/approve`, is 404. Rule suggestions work as before beside the
  new kinds.
- **AC7** A damaged budgets, goals or proposal file gives a 500 that names the file but not its contents.
- **AC8** HTTP tests for all eight routes: success, missing token, the other side's token (401), wrong Host or Origin,
  wrong method (405) and `no-store`; for POST also bad input without echo, and 413.
- **AC9** An SDK client lists exactly thirteen tools with the hints above, suggests a budget and a goal against a
  running server, and sees them in `get_plans` as waiting and, after approval, as approved with the edited amount.
  `agent-restrictions.test.ts` expects the thirteen.
- **AC10** Dashboard tests: the wording with and without a date, month and current plan; each button's request body;
  Edit, Cancel and focus; a bad amount sends nothing; a server error and a live update keep typed text; `saving` blocks
  clicks; over budget; a goal named `<img src=x>` shows as text; nothing is shown when all lists are empty.
- **AC11** `npm run sample-data` clears budgets, goals and proposals. The "no zod in the web bundle" test passes. Tests
  use only temporary data directories.
- **AC12** README.md, `docs/architecture.md` and `agent/AGENTS.md` are updated.

## Test command

`npm test`

## Assumptions

- **A budget is a monthly limit for one category, and a goal is an amount to save**, by a date or not. The architecture
  names both files but doesn't define them.
- **Goals have no progress yet**: that needs a choice of which money counts, which the request doesn't mention.
- **Editing means changing the amounts or date while approving**, in one step. Category and name are fixed, so an edit
  can't silently replace a different plan.
- **One budget per category and one goal per exact name.** Approving another replaces it, and the dashboard says so first.
- **Remove is added** although not requested: otherwise an approval couldn't be undone. Only the user can remove.
- **`get_plans` is added** so the agent can avoid repeats and see what the user decided. Rejections aren't recorded, so
  the agent sees only that a suggestion is no longer waiting.
- **Agent amounts are dollar text**, the form the other tools return, to avoid mistakes between cents and dollars.
- **"Spent" covers the newest month with data**, like the rest of the dashboard, and the month is named because it may
  be partial.
- **Suggestions carry no reason text**: the agent explains itself in the conversation.
- **Goal names count as untrusted** when read back, because the agent may have copied bank text into them.
- **The agent's token gains the right to write suggestions** of two new kinds, as the architecture plans. This may still
  need approval at merge.
