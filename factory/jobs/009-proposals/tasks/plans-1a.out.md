# implement plans-1a

target: packages/server/src/plans.ts
markers: propose-budget

## Turn 1 (tool_calls)

### Thinking

Let me analyze the brief and understand what I need to implement:

1. I need to implement the `proposeBudget` function in `packages/server/src/plans.ts`
2. The function should:
   - Parse the monthly limit from dollars to cents using `parseDollars`
   - Check if the category is in `CATEGORIES` or read from `CATEGORIES_FILE` - if not, throw `ChangeError(400, NO_CATEGORY)`
   - Check if a budget already exists for this category in `BUDGETS_FILE` - if yes, throw `ChangeError(400, BUDGET_EXISTS)`
   - Check if there's a waiting budget proposal for this category with the same limit - if yes, resolve with its id
   - Otherwise, write a new proposal with a random UUID
   - Delete all other waiting budget proposals for the same category
   - Return `{ status: "waiting for the user's approval", proposalId }`

Let me first read the file to understand the existing structure and imports.

### Tool read_file

```
{"path":"packages/server/src/plans.ts"}
```

→

```
    1  // Every change to budgets, goals and their proposals, and the agent's report of them. The changes
    2  // run through the one queue (enqueue); expected failures throw ChangeError with nothing written.
    3  import { randomUUID } from "node:crypto";
    4  import type { ApproveBudgetInput, ApproveGoalInput, ProposeBudgetInput, ProposeGoalInput } from "@finapp/shared/agent-inputs";
    5  import { CATEGORIES } from "@finapp/shared/categories";
    6  import { monthlyCashFlow } from "@finapp/shared/cash-flow";
    7  import { formatCents, parseDollars } from "@finapp/shared/money";
    8  import { MAX_GOALS } from "@finapp/shared/plans";
    9  import type { Category, Goal } from "@finapp/shared/schemas";
   10  import { ChangeError, NO_CATEGORY, NO_PROPOSAL } from "./labeling.ts";
   11  import { readDataSet, readPlans } from "./overview.ts";
   12  import { enqueue } from "./queue.ts";
   13  import { localDate } from "./sample.ts";
   14  import {
   15    BUDGETS_FILE,
   16    CATEGORIES_FILE,
   17    deleteProposal,
   18    GOALS_FILE,
   19    listProposals,
   20    readDataFile,
   21    writeDataFile,
   22    writeProposal,
   23  } from "./storage.ts";
   24  
   25  const WAITING = "waiting for the user's approval";
   26  const BUDGET_EXISTS = "That budget already exists.";
   27  const GOAL_EXISTS = "That goal already exists.";
   28  const PAST_DATE = "The target date must be in the future.";
   29  const TOO_MANY_GOALS = "There are already 20 goals, counting suggestions, which is the most allowed.";
   30  const NO_BUDGET = "That budget no longer exists.";
   31  const NO_GOAL = "That goal no longer exists.";
   32  
   33  /** What get_plans returns. Amounts are formatCents text. */
   34  export type PlansReport = {
   35    month: string | null;
   36    budgets: { category: Category; monthlyLimit: string; spent: string; left: string }[];
   37    goals: { targetAmount: string; targetDate: string | null; untrusted: { name: string } }[];
   38    waiting: {
   39      budgets: { category: Category; monthlyLimit: string }[];
   40      goals: { targetAmount: string; targetDate: string | null; untrusted: { name: string } }[];
   41    };
   42  };
   43  
   44  // FACTORY:BEGIN propose-budget
   45  /**
   46   * Saves a suggested budget, inside enqueue. input.monthlyLimit is dollar text already validated:
   47   * limitCents = parseDollars(input.monthlyLimit)!. It never writes BUDGETS_FILE. In this order:
   48   * - the category is neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY;
   49   * - BUDGETS_FILE has this category (Object.hasOwn) with this limit: ChangeError 400 BUDGET_EXISTS;
   50   * - a waiting budget proposal (listProposals, kind "budget") has this category and limit: resolve
   51   *   with its id, writing nothing;
   52   * - else write { kind: "budget", category, limitCents } under randomUUID() with writeProposal,
   53   *   and only then delete every other waiting budget proposal for that category.
   54   * Resolves to { status: WAITING, proposalId }.
   55   */
   56  export function proposeBudget(dir: string, input: ProposeBudgetInput): Promise<{ status: "waiting for the user's approval"; proposalId: string }> {
   57    throw new Error("not implemented");
   58  }
   59  // FACTORY:END propose-budget
   60  
   61  // FACTORY:BEGIN propose-goal
   62  /**
   63   * Saves a suggested goal, inside enqueue. targetCents = parseDollars(input.targetAmount)!, and an
   64   * omitted input.targetDate is stored as null. It never writes GOALS_FILE. In this order:
   65   * - a targetDate is given and is <= today (plain string comparison): ChangeError 400 PAST_DATE;
   66   * - GOALS_FILE has this name (Object.hasOwn) with this amount and date: 400 GOAL_EXISTS;
   67   * - a waiting goal proposal has this name, amount and date: resolve with its id, write nothing;
   68   * - the name is new (not in GOALS_FILE and in no waiting goal proposal) and the distinct
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the structure. I need to implement `proposeBudget` following the pattern described in the brief and similar to `proposeRule` in `labeling.ts`. Let me check that file to understand the pattern better.

### Tool read_file

```
{"path":"packages/server/src/labeling.ts"}
```

→

```
    1  // Every change to labels, rules and proposals. All of them run through one queue.
    2  import { randomUUID } from "node:crypto";
    3  import type { LabelTransactionsInput, ProposeRuleInput, SetLabelInput } from "@finapp/shared/agent-inputs";
    4  import { CATEGORIES, MAX_CUSTOM_CATEGORIES, normalizeCategoryName } from "@finapp/shared/categories";
    5  import { effectiveLabels, ruleEffect } from "@finapp/shared/labels";
    6  import type { Category, Label } from "@finapp/shared/schemas";
    7  import { readLabelSources } from "./overview.ts";
    8  import { enqueue } from "./queue.ts";
    9  import {
   10    CATEGORIES_FILE,
   11    deleteProposal,
   12    LABELS_FILE,
   13    listRuleProposals,
   14    readDataFile,
   15    RULES_FILE,
   16    writeDataFile,
   17    writeProposal,
   18  } from "./storage.ts";
   19  
   20  export const NO_MATCH = "No transaction has that merchant. Copy it exactly from list_transactions.";
   21  const RULE_EXISTS = "That rule already exists.";
   22  const NO_TRANSACTION = "That transaction no longer exists.";
   23  export const NO_PROPOSAL = "That suggestion is no longer waiting.";
   24  const NO_RULE = "That rule no longer exists.";
   25  export const NO_CATEGORY = "No category has that name. Copy it exactly from get_categories.";
   26  const BAD_NAME = "A category needs 1 to 40 characters with a letter or number, and can't reuse a built-in name.";
   27  const CATEGORY_EXISTS = "You already have that category.";
   28  const TOO_MANY = "You already have 50 categories, which is the most allowed.";
   29  const WAITING = "waiting for the user's approval";
   30  
   31  /** An expected failure. Nothing has been written when it is thrown. */
   32  export class ChangeError extends Error {
   33    override name = "ChangeError";
   34    readonly status: 400 | 404;
   35  
   36  /** An Error with `message`, and the HTTP status to answer with. */
   37  constructor(status: 400 | 404, message: string) {
   38    super(message);
   39    this.status = status;
   40  }
   41  }
   42  
   43  /**
   44   * Stores the agent's labels, inside enqueue. First: if any item's category is neither in
   45   * CATEGORIES nor in the stored CATEGORIES_FILE, throws ChangeError 400 NO_CATEGORY and writes
   46   * nothing. Then reads readLabelSources(dir). For each item of
   47   * input.labels, in order: an id no transaction has goes to unknownIds; an id whose effective
   48   * label (effectiveLabels) has setBy "user" (the user's own label or a rule) goes to
   49   * keptUserChoice; every other is stored as { category, setBy: "agent" } and counted in
   50   * `labeled`, even if unchanged. If labeled is 0, writes nothing; else writes LABELS_FILE once,
   51   * keeping all other stored labels (build it with Object.fromEntries; use Object.hasOwn for
   52   * lookups). Both lists are in input order. The input was already validated.
   53   */
   54  export function labelTransactions(
   55    dir: string,
   56    input: LabelTransactionsInput,
   57  ): Promise<{ labeled: number; keptUserChoice: string[]; unknownIds: string[] }> {
   58    return enqueue(async () => {
   59      // First: validate all categories
   60      const customCategories = await readDataFile(dir, CATEGORIES_FILE);
   61      const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
   62  
   63      for (const item of input.labels) {
   64        if (!allCategories.includes(item.category)) {
   65          throw new ChangeError(400, NO_CATEGORY);
   66        }
   67      }
   68  
   69      const sources = await readLabelSources(dir);
   70      const effective = effectiveLabels(sources);
   71      const txIds = new Set(sources.transactions.map((tx) => tx.id));
   72  
   73      const unknownIds: string[] = [];
   74      const keptUserChoice: string[] = [];
   75      let labeled = 0;
   76      const updates: [string, Label][] = [];
   77  
   78      for (const ite
```

## Turn 3 (tool_calls)

### Thinking

Now I understand the pattern. Let me implement `proposeBudget` following the same structure as `proposeRule`.

The function should:
1. Be wrapped in `enqueue`
2. Parse the limit from dollars to cents using `parseDollars(input.monthlyLimit)!`
3. Check if the category is valid (in CATEGORIES or CATEGORIES_FILE) - throw `ChangeError(400, NO_CATEGORY)` if not
4. Check if a budget already exists for this category with this limit in BUDGETS_FILE - throw `ChangeError(400, BUDGET_EXISTS)` if yes
5. Check if there's a waiting budget proposal with the same category and limit - if yes, return its id
6. Otherwise, write a new proposal and delete other waiting budget proposals for that category
7. Return `{ status: WAITING, proposalId }`

Let me write the implementation:

```ts
export function proposeBudget(dir: string, input: ProposeBudgetInput): Promise<{ status: "waiting for the user's approval"; proposalId: string }> {
  return enqueue(async () => {
    const limitCents = parseDollars(input.monthlyLimit)!;
    
    // Validate category
    const customCategories = await readDataFile(dir, CATEGORIES_FILE);
    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
    if (!allCategories.includes(input.category)) {
      throw new ChangeError(400, NO_CATEGORY);
    }
    
    // Check if budget already exists with same limit
    const budgets = await readDataFile(dir, BUDGETS_FILE);
    if (Object.hasOwn(budgets, input.category) && budgets[input.category] === limitCents) {
      throw new ChangeError(400, BUDGET_EXISTS);
    }
    
    // Check for existing waiting proposal
    const proposals = await listProposals(dir);
    const existing = proposals.find(
      (p) => p.proposal.kind === "budget" && p.proposal.category === input.category && p.proposal.limitCents === limitCents
    );
    
    if (existing) {
      return {
        status: WAITING,
        proposalId: existing.id,
      };
    }
    
    // Write new proposal
    const proposalId = randomUUID();
    await writeProposal(dir, proposalId, { kind: "budget", category: input.category, limitCents });
    
    // Delete other waiting budget proposals for this category
    for (const p of proposals) {
      if (p.proposal.kind === "budget" && p.proposal.category === input.category) {
        await deleteProposal(dir, p.id);
      }
    }
    
    return {
      status: WAITING,
      proposalId,
    };
  });
}
```

Wait, I need to check the types more carefully. Let me look at the Proposal type and what `listProposals` returns.

From the brief:
- `listProposals(dir): Promise<{ id: string; proposal: Proposal }[]>`
- `Proposal: { kind: "budget"; category; limitCents } | { kind: "goal"; name; targetCents; targetDate } | { kind: "rule"; merchant; category }`

So `p.proposal.kind === "budget"` and `p.proposal.category` and `p.proposal.limitCents` should work.

But I need to be careful with `noUncheckedIndexedAccess`. When I access `budgets[input.category]`, TypeScript might complain because `input.category` is a `Category` type but budgets is `Record<string, number>`. Let me check the existing code...

Looking at `approveBudget`:
```ts
const budgets = await readDataFile(dir, BUDGETS_FILE);
const newBudgets: Record<string, number> = Object.fromEntries(
  Object.entries(budgets),
);
newBudgets[found.proposal.category] = parseDollars(input.monthlyLimit)!;
```

So it seems like they just use `Record<string, number>` and access it directly. That should be fine since `Category` is a string type.

Actually, wait - I'm using `budgets[input.category]` which with `noUncheckedIndexedAccess` might return `number | undefined`. I need to handle that:

```ts
if (Object.hasOwn(budgets, input.category) && budgets[input.category] === limitCents) {
```

Actually, `Object.hasOwn` should narrow the type in TypeScript. Let me check... Yes, `Object.hasOwn(obj, key)` is a type guard that narrows `obj[key]` to be non-undefined.

Let me also check if `CATEGORIES` is typed correctly. Looking at line 5:
```ts
import { CATEGORIES } from "@finapp/shared/categories";
```

And in `proposeRule`:
```ts
const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];
```

So I need to cast it as well.

Now let me finalize my implementation. I think it looks good. Let me write it.

### Tool write_function

```
{"marker":"propose-budget","code":"// FACTORY:BEGIN propose-budget\n/**\n * Saves a suggested budget, inside enqueue. input.monthlyLimit is dollar text already validated:\n * limitCents = parseDollars(input.monthlyLimit)!. It never writes BUDGETS_FILE. In this order:\n * - the category is neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY;\n * - BUDGETS_FILE has this category (Object.hasOwn) with this limit: ChangeError 400 BUDGET_EXISTS;\n * - a waiting budget proposal (listProposals, kind \"budget\") has this category and limit: resolve\n *   with its id, writing nothing;\n * - else write { kind: \"budget\", category, limitCents } under randomUUID() with writeProposal,\n *   and only then delete every other waiting budget proposal for that category.\n * Resolves to { status: WAITING, proposalId }.\n */\nexport function proposeBudget(dir: string, input: ProposeBudgetInput): Promise<{ status: \"waiting for the user's approval\"; proposalId: string }> {\n  return enqueue(async () => {\n    const limitCents = parseDollars(input.monthlyLimit)!;\n\n    // Validate category\n    const customCategories = await readDataFile(dir, CATEGORIES_FILE);\n    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];\n    if (!allCategories.includes(input.category)) {\n      throw new ChangeError(400, NO_CATEGORY);\n    }\n\n    // Check if budget already exists with same limit\n    const budgets = await readDataFile(dir, BUDGETS_FILE);\n    if (Object.hasOwn(budgets, input.category) && budgets[input.category] === limitCents) {\n      throw new ChangeError(400, BUDGET_EXISTS);\n    }\n\n    // Check for existing waiting proposal with same category and limit\n    const proposals = await listProposals(dir);\n    const existing = proposals.find(\n      (p) =>\n        p.proposal.kind === \"budget\" &&\n        p.proposal.category === input.category &&\n        p.proposal.limitCents === limitCents,\n    );\n\n    if (existing) {\n      return { status: WAITING, proposalId: existing.id };\n    }\n\n    // Write new proposal\n    const proposalId = randomUUID();\n    await writeProposal(dir, proposalId, {\n      kind: \"budget\",\n      category: input.category,\n      limitCents,\n    });\n\n    // Delete other waiting budget proposals for this category\n    for (const p of proposals) {\n      if (p.proposal.kind === \"budget\" && p.proposal.category === input.category) {\n        await deleteProposal(dir, p.id);\n      }\n    }\n\n    return { status: WAITING, proposalId };\n  });\n}\n// FACTORY:END propose-budget"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 4 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me write it again without them.

### Tool write_function

```
{"marker":"propose-budget","code":"/**\n * Saves a suggested budget, inside enqueue. input.monthlyLimit is dollar text already validated:\n * limitCents = parseDollars(input.monthlyLimit)!. It never writes BUDGETS_FILE. In this order:\n * - the category is neither in CATEGORIES nor in CATEGORIES_FILE: ChangeError 400 NO_CATEGORY;\n * - BUDGETS_FILE has this category (Object.hasOwn) with this limit: ChangeError 400 BUDGET_EXISTS;\n * - a waiting budget proposal (listProposals, kind \"budget\") has this category and limit: resolve\n *   with its id, writing nothing;\n * - else write { kind: \"budget\", category, limitCents } under randomUUID() with writeProposal,\n *   and only then delete every other waiting budget proposal for that category.\n * Resolves to { status: WAITING, proposalId }.\n */\nexport function proposeBudget(dir: string, input: ProposeBudgetInput): Promise<{ status: \"waiting for the user's approval\"; proposalId: string }> {\n  return enqueue(async () => {\n    const limitCents = parseDollars(input.monthlyLimit)!;\n\n    // Validate category\n    const customCategories = await readDataFile(dir, CATEGORIES_FILE);\n    const allCategories = [...(CATEGORIES as readonly string[]), ...customCategories];\n    if (!allCategories.includes(input.category)) {\n      throw new ChangeError(400, NO_CATEGORY);\n    }\n\n    // Check if budget already exists with same limit\n    const budgets = await readDataFile(dir, BUDGETS_FILE);\n    if (Object.hasOwn(budgets, input.category) && budgets[input.category] === limitCents) {\n      throw new ChangeError(400, BUDGET_EXISTS);\n    }\n\n    // Check for existing waiting proposal with same category and limit\n    const proposals = await listProposals(dir);\n    const existing = proposals.find(\n      (p) =>\n        p.proposal.kind === \"budget\" &&\n        p.proposal.category === input.category &&\n        p.proposal.limitCents === limitCents,\n    );\n\n    if (existing) {\n      return { status: WAITING, proposalId: existing.id };\n    }\n\n    // Write new proposal\n    const proposalId = randomUUID();\n    await writeProposal(dir, proposalId, {\n      kind: \"budget\",\n      category: input.category,\n      limitCents,\n    });\n\n    // Delete other waiting budget proposals for this category\n    for (const p of proposals) {\n      if (p.proposal.kind === \"budget\" && p.proposal.category === input.category) {\n        await deleteProposal(dir, p.id);\n      }\n    }\n\n    return { status: WAITING, proposalId };\n  });\n}"}
```

→

```
OK: wrote 59 lines between the propose-budget markers; all functions written
```

## Stopped: every marker written
