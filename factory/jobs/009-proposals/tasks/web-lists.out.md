# implement web-lists

target: packages/web/src/PlansSection.tsx
markers: budget-table, goal-list, plans-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing imports, types, and helpers available.

### Tool read_file

```
{"path":"packages/web/src/PlansSection.tsx"}
```

→

```
    1  // Budgets and savings goals: the agent's suggestions, and the plans the user approved.
    2  import type {
    3    OverviewBudget,
    4    OverviewBudgetProposal,
    5    OverviewGoal,
    6    OverviewGoalProposal,
    7  } from "@finapp/shared/overview";
    8  import { formatCents, parseDollars } from "@finapp/shared/money";
    9  import { useEffect, useRef, useState, type FormEvent, type ReactElement } from "react";
   10  import type { Change } from "./changes.ts";
   11  import { categoryLabel, formatDay, formatMonth } from "./format.ts";
   12  
   13  const BAD_AMOUNT = "Enter an amount from $0.01 to $10,000,000.00.";
   14  
   15  type Saving = { saving: boolean; onChange: Change };
   16  type Props = Saving & {
   17    budgetProposals: OverviewBudgetProposal[];
   18    goalProposals: OverviewGoalProposal[];
   19    budgets: OverviewBudget[];
   20    goals: OverviewGoal[];
   21    /** The newest month with data, YYYY-MM, or null. */
   22    month: string | null;
   23  };
   24  
   25  // FACTORY:BEGIN goal-summary
   26  /**
   27   * A goal's amount and date as words: formatCents(targetCents), followed by
   28   * " by <formatDay(targetDate)>" when targetDate is not null. (5000_00, "2027-06-01") gives
   29   * "$5,000.00 by Jun 1, 2027"; (500000, null) gives "$5,000.00".
   30   */
   31  export function goalSummary(targetCents: number, targetDate: string | null): string {
   32    const base = formatCents(targetCents);
   33    if (targetDate === null) return base;
   34    return `${base} by ${formatDay(targetDate)}`;
   35  }
   36  // FACTORY:END goal-summary
   37  
   38  // FACTORY:BEGIN budget-suggestion
   39  /**
   40   * One suggested budget, as an <li> (no key here). <Label> below is categoryLabel(category).
   41   * Not editing:
   42   *   <p>{`Spend at most ${formatCents(limitCents)} a month on <Label>`}</p>
   43   *   <p className="note">{`Spent ${formatCents(spentCents)} in ${formatMonth(month)}.`}</p>  (only if month is not null)
   44   *   <p className="note">{`Replaces your current limit of ${formatCents(currentLimitCents)}.`}</p>  (only if not null)
   45   *   three type="button" buttons with text Approve, Edit, Reject and aria-label
   46   *   `Approve budget for <Label>`, `Edit budget for <Label>`, `Reject budget for <Label>`.
   47   * Approve: onChange("/api/budgets/approve", { id, monthlyLimit: formatCents(limitCents).slice(1) })
   48   *   (so 45000 is sent as "450.00"). Reject: onChange("/api/plans/reject", { id }).
   49   * Edit swaps the three buttons (the <p> lines stay) for
   50   *   <form className="plan-form" noValidate>
   51   *     <label>Monthly limit <input type="text" inputMode="decimal"></label>  (controlled)
   52   *     the error <p role="alert" id={useId-or-`limit-error-${id}`}>{BAD_AMOUNT}</p>, only when shown
   53   *     <button type="submit">Approve with changes</button> <button type="button">Cancel</button>
   54   * The field starts with formatCents(limitCents).slice(1) each time the form is opened.
   55   * Submitting (preventDefault): if parseDollars(text) is null, show the error, give the input
   56   * aria-invalid="true" and aria-describedby the error's id, and send nothing; else remove the
   57   * error and onChange("/api/budgets/approve", { id, monthlyLimit: text.trim() }). The form stays
   58   * open with the typed text (the list removes this item when the save succeeds; after a server
   59   * error, or a new `proposal` object with the same id from a live update, the text must remain: so
   60   * never copy props into the field after opening).
   61   * Cancel closes the form and drops the edits and the error.
   62   * Focus: when the form opens, focus moves to the input; after Cancel it moves back to the Edit
   63   * button (useRef and useEffect; do not move focus on first render).
   64   * While `saving`: every button (also submit) has aria-disabled="true" (never the disabled
   65   * attribute) and does not
```

### Tool read_file

```
{"path":"packages/web/src/RulesSection.tsx"}
```

→

```
    1  import type { OverviewRule, OverviewRuleProposal } from "@finapp/shared/overview";
    2  import type { ReactElement } from "react";
    3  import type { Change } from "./changes.ts";
    4  import { categoryLabel } from "./format.ts";
    5  
    6  type Props = {
    7    proposals: OverviewRuleProposal[];
    8    rules: OverviewRule[];
    9    saving: boolean;
   10    onChange: Change;
   11  };
   12  
   13  /**
   14   * Suggested and approved rules. Returns null when both lists are empty. Otherwise a fragment
   15   * written as <>{proposals.length > 0 && <section>}{rules.length > 0 && <section>}</> (no array),
   16   * so each section keeps its position:
   17   * when `proposals` is not empty:
   18   * <section aria-labelledby="suggested-rules-heading">
   19   *   <h2 id="suggested-rules-heading">Suggested rules</h2>
   20   *   <ul className="rules"> one <li key={id}> per proposal, in order:
   21   *     <p>Always label {merchant} as {categoryLabel(category)}</p>
   22   *     <p className="note">Matches {matching} transactions and changes {changing}. Labels you set yourself stay.</p>
   23   *     (each <p> holds one string; "transaction" instead of "transactions" when matching is 1)
   24   *     <button type="button" aria-label={`Approve rule for ${merchant}`}>Approve</button>
   25   *     <button type="button" aria-label={`Reject rule for ${merchant}`}>Reject</button>
   26   * when `rules` is not empty:
   27   * <section aria-labelledby="your-rules-heading">
   28   *   <h2 id="your-rules-heading">Your rules</h2>
   29   *   <ul className="rules"> one <li key={merchant}> per rule, in order:
   30   *     <span className="merchant">{merchant}</span> <span>{categoryLabel(category)}</span>
   31   *     <span className="note">{"1 transaction" or "<n> transactions"}</span> (one string, matching)
   32   *     <button type="button" aria-label={`Remove rule for ${merchant}`}>Remove</button>
   33   * Buttons call onChange("/api/rules/approve", { id }), onChange("/api/rules/reject", { id }) and
   34   * onChange("/api/rules/remove", { merchant }). While `saving`, every button has
   35   * aria-disabled="true" (never the disabled attribute) and clicks do nothing. Merchants are bank
   36   * text: render them only as React text.
   37   */
   38  export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
   39    if (proposals.length === 0 && rules.length === 0) {
   40      return null;
   41    }
   42  
   43    return (
   44      <>
   45        {proposals.length > 0 && (
   46          <section aria-labelledby="suggested-rules-heading">
   47            <h2 id="suggested-rules-heading">Suggested rules</h2>
   48            <ul className="rules">
   49              {proposals.map((p) => (
   50                <li key={p.id}>
   51                  <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>
   52                  <p className="note">Matches {p.matching} {p.matching === 1 ? "transaction" : "transactions"} and changes {p.changing}. Labels you set yourself stay.</p>
   53                  <button
   54                    type="button"
   55                    aria-label={`Approve rule for ${String(p.merchant)}`}
   56                    aria-disabled={saving ? "true" : undefined}
   57                    onClick={saving ? undefined : () => onChange("/api/rules/approve", { id: p.id })}
   58                  >Approve</button>
   59                  <button
   60                    type="button"
   61                    aria-label={`Reject rule for ${String(p.merchant)}`}
   62                    aria-disabled={saving ? "true" : undefined}
   63                    onClick={saving ? undefined : () => onChange("/api/rules/reject", { id: p.id })}
   64                  >Reject</button>
   65                </li>
   66              ))}
   67            </ul>
   68          </section>
   69        )}
   70        {rules.length > 0 && (
   
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the file structure and patterns. Let me also check the test file to understand what's expected:

### Tool read_file

```
{"path":"packages/web/src/plans.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC10: budgets and goals in the dashboard.
    3  import type { Overview } from "@finapp/shared/overview";
    4  import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { App } from "./App.tsx";
    7  import { TOOL_PHRASES } from "./ChatSection.tsx";
    8  import { withIdleChat } from "./chat-stub.ts";
    9  import { goalSummary, PlansSection } from "./PlansSection.tsx";
   10  
   11  const TOKEN = "ab".repeat(32);
   12  const HOSTILE = "<img src=x>";
   13  const BAD_AMOUNT = "Enter an amount from $0.01 to $10,000,000.00.";
   14  
   15  type Props = Parameters<typeof PlansSection>[0];
   16  const EMPTY: Props = {
   17    budgetProposals: [], goalProposals: [], budgets: [], goals: [], month: "2026-12", saving: false, onChange: () => {},
   18  };
   19  const budgetProposal = { id: "b1", category: "dining", limitCents: 45000, spentCents: 12000, currentLimitCents: 40000 };
   20  const goalProposal = {
   21    id: "g1", name: "Vacation", targetCents: 500000, targetDate: "2027-06-01",
   22    current: { targetCents: 400000, targetDate: "2027-06-01" as string | null },
   23  };
   24  
   25  const onChange = vi.fn();
   26  beforeEach(() => {
   27    onChange.mockReset();
   28  });
   29  afterEach(() => {
   30    cleanup();
   31    vi.unstubAllGlobals();
   32    vi.useRealTimers();
   33  });
   34  
   35  const show = (props: Partial<Props>) => render(<PlansSection {...EMPTY} onChange={onChange} {...props} />);
   36  const button = (name: string) => screen.getByRole("button", { name });
   37  const click = (name: string) => fireEvent.click(button(name));
   38  const input = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
   39  const type = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
   40  const items = () => screen.getAllByRole("listitem").map((li) => [...li.querySelectorAll("p")].map((p) => p.textContent));
   41  const headings = () => screen.queryAllByRole("heading", { level: 2 }).map((h) => h.textContent);
   42  
   43  describe("goalSummary", () => {
   44    it("words the amount and date", () => {
   45      expect(goalSummary(500000, "2027-06-01")).toBe("$5,000.00 by Jun 1, 2027");
   46      expect(goalSummary(500000, null)).toBe("$5,000.00");
   47    });
   48  });
   49  
   50  describe("suggestions", () => {
   51    it("words each with its month, date and what it replaces", () => {
   52      show({ budgetProposals: [budgetProposal], goalProposals: [goalProposal] });
   53      expect(headings()).toEqual(["Suggested budgets and goals"]);
   54      expect(items()).toEqual([
   55        ["Spend at most $450.00 a month on Dining", "Spent $120.00 in December 2026.", "Replaces your current limit of $400.00."],
   56        ["Save $5,000.00 for Vacation by Jun 1, 2027", "Replaces your current goal of $4,000.00 by Jun 1, 2027."],
   57      ]);
   58    });
   59  
   60    it("leaves out the month, date and current plan when there are none", () => {
   61      show({
   62        month: null,
   63        budgetProposals: [{ ...budgetProposal, currentLimitCents: null }],
   64        goalProposals: [{ ...goalProposal, targetDate: null, current: null }],
   65      });
   66      expect(items()).toEqual([["Spend at most $450.00 a month on Dining"], ["Save $5,000.00 for Vacation"]]);
   67    });
   68  
   69    it("approves and rejects with the values shown", () => {
   70      show({ budgetProposals: [budgetProposal], goalProposals: [goalProposal] });
   71      click("Approve budget for Dining");
   72      click("Reject budget for Dining");
   73      click("Approve goal Vacation");
   74      click("Reject goal Vacation");
   75      expect(onChange.mock.calls).toEqual([
   76        ["/api/budgets/approve", { id: "b1", monthlyLimit: "450.00" }],
   77     
```

## Turn 3 (tool_calls)

### Thinking

Now I have a clear picture of what's needed. Let me implement the three functions:

1. **BudgetTable**: Renders a table of approved budgets with spent/left columns and remove buttons.
2. **GoalList**: Renders a list of approved goals with remove buttons.
3. **PlansSection**: Combines suggestions (budgetProposals and goalProposals) with approved budgets and goals.

Let me write each function:

### BudgetTable
- Section with heading "Your budgets"
- Note about month if not null
- Table with headers: Category, Monthly limit, Spent, Left, Remove
- Each row: category label, limit, spent, left (or "X over"), remove button
- Remove calls onChange("/api/budgets/remove", { category })
- While saving: aria-disabled="true" on buttons, no-op clicks

### GoalList
- Section with heading "Your goals"
- UL with className "rules"
- Each goal: merchant span, amount span, optional date span, remove button
- Remove calls onChange("/api/goals/remove", { name })
- While saving: aria-disabled="true"

### PlansSection
- Return null if all four lists empty
- Fragment with three conditional children:
  1. If any proposals: section with BudgetSuggestion and GoalSuggestion items
  2. If budgets not empty: BudgetTable
  3. If goals not empty: GoalList

Let me write these functions now.

### Tool write_function

```
{"marker":"budget-table","code":"export function BudgetTable({\n  budgets,\n  month,\n  saving,\n  onChange,\n}: Saving & { budgets: OverviewBudget[]; month: string | null }): ReactElement {\n  return (\n    <section aria-labelledby=\"budgets-heading\">\n      <h2 id=\"budgets-heading\">Your budgets</h2>\n      {month !== null && (\n        <p className=\"note\">{`Spent and left are for ${formatMonth(month)}.`}</p>\n      )}\n      <div className=\"table-scroll\" tabIndex={0}>\n        <table aria-labelledby=\"budgets-heading\">\n          <thead>\n            <tr>\n              <th scope=\"col\">Category</th>\n              <th scope=\"col\" className=\"amount\">Monthly limit</th>\n              <th scope=\"col\" className=\"amount\">Spent</th>\n              <th scope=\"col\" className=\"amount\">Left</th>\n              <th scope=\"col\">Remove</th>\n            </tr>\n          </thead>\n          <tbody>\n            {budgets.map((budget) => {\n              const { category, limitCents, spentCents } = budget;\n              const label = categoryLabel(category);\n              const leftCents = limitCents - spentCents;\n              return (\n                <tr key={category}>\n                  <th scope=\"row\">{label}</th>\n                  <td className=\"amount\">{formatCents(limitCents)}</td>\n                  <td className=\"amount\">{formatCents(spentCents)}</td>\n                  <td className=\"amount\">\n                    {spentCents > limitCents\n                      ? `${formatCents(spentCents - limitCents)} over`\n                      : formatCents(leftCents)}\n                  </td>\n                  <td>\n                    <button\n                      type=\"button\"\n                      aria-label={`Remove budget for ${label}`}\n                      aria-disabled={saving ? \"true\" : undefined}\n                      onClick={saving ? undefined : () => onChange(\"/api/budgets/remove\", { category })}\n                    >Remove</button>\n                  </td>\n                </tr>\n              );\n            })}\n          </tbody>\n        </table>\n      </div>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 73 lines between the budget-table markers; still to write: goal-list, plans-section
```

### Tool write_function

```
{"marker":"goal-list","code":"export function GoalList({ goals, saving, onChange }: Saving & { goals: OverviewGoal[] }): ReactElement {\n  return (\n    <section aria-labelledby=\"goals-heading\">\n      <h2 id=\"goals-heading\">Your goals</h2>\n      <ul className=\"rules\">\n        {goals.map((goal) => (\n          <li key={goal.name}>\n            <span className=\"merchant\">{String(goal.name)}</span>\n            <span>{formatCents(goal.targetCents)}</span>\n            {goal.targetDate !== null && (\n              <span className=\"note\">{`by ${formatDay(goal.targetDate)}`}</span>\n            )}\n            <button\n              type=\"button\"\n              aria-label={`Remove goal ${String(goal.name)}`}\n              aria-disabled={saving ? \"true\" : undefined}\n              onClick={saving ? undefined : () => onChange(\"/api/goals/remove\", { name: goal.name })}\n            >Remove</button>\n          </li>\n        ))}\n      </ul>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 35 lines between the goal-list markers; still to write: plans-section
```

### Tool write_function

```
{"marker":"plans-section","code":"export function PlansSection({\n  budgetProposals,\n  goalProposals,\n  budgets,\n  goals,\n  month,\n  saving,\n  onChange,\n}: Props): ReactElement | null {\n  const hasProposals = budgetProposals.length > 0 || goalProposals.length > 0;\n  const hasBudgets = budgets.length > 0;\n  const hasGoals = goals.length > 0;\n\n  if (!hasProposals && !hasBudgets && !hasGoals) {\n    return null;\n  }\n\n  return (\n    <>\n      {hasProposals && (\n        <section aria-labelledby=\"suggested-plans-heading\">\n          <h2 id=\"suggested-plans-heading\">Suggested budgets and goals</h2>\n          <ul className=\"rules\">\n            {budgetProposals.map((proposal) => (\n              <BudgetSuggestion\n                key={proposal.id}\n                proposal={proposal}\n                month={month}\n                saving={saving}\n                onChange={onChange}\n              />\n            ))}\n            {goalProposals.map((proposal) => (\n              <GoalSuggestion\n                key={proposal.id}\n                proposal={proposal}\n                saving={saving}\n                onChange={onChange}\n              />\n            ))}\n          </ul>\n        </section>\n      )}\n      {hasBudgets && (\n        <BudgetTable\n          budgets={budgets}\n          month={month}\n          saving={saving}\n          onChange={onChange}\n        />\n      )}\n      {hasGoals && (\n        <GoalList\n          goals={goals}\n          saving={saving}\n          onChange={onChange}\n        />\n      )}\n    </>\n  );\n}"}
```

→

```
OK: wrote 73 lines between the plans-section markers; all functions written
```

## Stopped: every marker written
