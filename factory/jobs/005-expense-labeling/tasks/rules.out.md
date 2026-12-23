# implement rules

target: packages/web/src/RulesSection.tsx
markers: rules-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file and understanding the context. I need to:
1. Read the target file `packages/web/src/RulesSection.tsx` to see the imports and existing structure
2. Read the types from `packages/shared/src/overview.ts`
3. Read the `categoryLabel` function from `packages/web/src/format.ts`
4. Read the tests from `packages/web/src/changes.test.tsx`

Let me start by reading these files.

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
   13  // FACTORY:BEGIN rules-section
   14  /**
   15   * Suggested and approved rules. Returns null when both lists are empty. Otherwise a fragment of:
   16   * when `proposals` is not empty:
   17   * <section aria-labelledby="suggested-rules-heading">
   18   *   <h2 id="suggested-rules-heading">Suggested rules</h2>
   19   *   <ul className="rules"> one <li key={id}> per proposal, in order:
   20   *     <p>Always label {merchant} as {categoryLabel(category)}</p>
   21   *     <p className="note">Matches {matching} transactions and changes {changing}. Labels you set yourself stay.</p>
   22   *     (each <p> holds one string; "transaction" instead of "transactions" when matching is 1)
   23   *     <button type="button" aria-label={`Approve rule for ${merchant}`}>Approve</button>
   24   *     <button type="button" aria-label={`Reject rule for ${merchant}`}>Reject</button>
   25   * when `rules` is not empty:
   26   * <section aria-labelledby="your-rules-heading">
   27   *   <h2 id="your-rules-heading">Your rules</h2>
   28   *   <ul className="rules"> one <li key={merchant}> per rule, in order:
   29   *     <span>{merchant}</span> <span>{categoryLabel(category)}</span>
   30   *     <span className="note">{"1 transaction" or "<n> transactions"}</span> (one string, matching)
   31   *     <button type="button" aria-label={`Remove rule for ${merchant}`}>Remove</button>
   32   * Buttons call onChange("/api/rules/approve", { id }), onChange("/api/rules/reject", { id }) and
   33   * onChange("/api/rules/remove", { merchant }). While `saving`, every button has
   34   * aria-disabled="true" (never the disabled attribute) and clicks do nothing. Merchants are bank
   35   * text: render them only as React text.
   36   */
   37  export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
   38    throw new Error("not implemented");
   39  }
   40  // FACTORY:END rules-section
```

### Tool read_file

```
{"path":"packages/shared/src/overview.ts"}
```

→

```
    1  // What GET /api/overview replies with. Types only.
    2  import type { MonthlyCashFlow } from "./cash-flow.ts";
    3  import type { MonthlySpending } from "./reports.ts";
    4  import type { Account, Category, Transaction } from "./schemas.ts";
    5  
    6  export type OverviewTransaction = Transaction & { category: Category | null };
    7  
    8  /** An approved rule, with how many transactions have its merchant. */
    9  export type OverviewRule = { merchant: string; category: Category; matching: number };
   10  
   11  /** A suggested rule waiting for the user; `matching` and `changing` are ruleEffect's counts. */
   12  export type OverviewRuleProposal = OverviewRule & { id: string; changing: number };
   13  
   14  export interface Overview {
   15    accounts: Account[];
   16    transactions: OverviewTransaction[];
   17    cashFlow: MonthlyCashFlow[];
   18    spending: MonthlySpending[];
   19    /** Sorted by merchant (plain <). */
   20    rules: OverviewRule[];
   21    /** Sorted by merchant (plain <). */
   22    ruleProposals: OverviewRuleProposal[];
   23  }
```

### Tool read_file

```
{"path":"packages/web/src/format.ts"}
```

→

```
    1  // How values are shown on the dashboard.
    2  import { formatCents } from "@finapp/shared/money";
    3  import type { Account, Category } from "@finapp/shared/schemas";
    4  
    5  /**
    6   * "2026-12-22" gives "Dec 22, 2026" (en-US, short month), computed in UTC so the computer's
    7   * time zone never changes the day. `date` is a real YYYY-MM-DD date.
    8   */
    9  export function formatDay(date: string): string {
   10    const [year, month, day] = date.split("-");
   11    const d = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
   12    return d.toLocaleDateString("en-US", {
   13      timeZone: "UTC",
   14      month: "short",
   15      day: "numeric",
   16      year: "numeric",
   17    });
   18  }
   19  
   20  /**
   21   * "2026-12" gives "December 2026" (en-US, long month), computed in UTC. `month` is YYYY-MM.
   22   */
   23  export function formatMonth(month: string): string {
   24    const [year, mo] = month.split("-");
   25    const d = new Date(Date.UTC(Number(year), Number(mo) - 1, 1));
   26    return d.toLocaleDateString("en-US", {
   27      timeZone: "UTC",
   28      month: "long",
   29      year: "numeric",
   30    });
   31  }
   32  
   33  /**
   34   * A category as words: the first letter capitalized and every "_" replaced by a space, so
   35   * "card_payment" gives "Card payment" and "dining" gives "Dining". null gives "Unlabeled".
   36   */
   37  export function categoryLabel(category: Category | null): string {
   38    if (category === null) return "Unlabeled";
   39    return category.replace(/_/g, " ").replace(/\b\w/, (c) => c.toUpperCase());
   40  }
   41  
   42  /**
   43   * An account's balance. A negative balance on a "credit" or "loan" account is money owed:
   44   * formatCents of the positive amount followed by " owed" ("$3,000.00 owed"). Otherwise
   45   * formatCents(account.balanceCents), so an overdrawn checking account keeps its minus sign.
   46   */
   47  export function formatBalance(account: Account): string {
   48    if ((account.type === "credit" || account.type === "loan") && account.balanceCents < 0) {
   49      return formatCents(-account.balanceCents) + " owed";
   50    }
   51    return formatCents(account.balanceCents);
   52  }
```

## Turn 2 (tool_calls)

### Thinking

Now let me read the tests to understand what's expected:

### Tool read_file

```
{"path":"packages/web/src/changes.test.tsx"}
```

→

```
    1  // @vitest-environment jsdom
    2  // AC11: changing categories and rules from the dashboard.
    3  import type { Overview, OverviewTransaction } from "@finapp/shared/overview";
    4  import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
    5  import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
    6  import { App } from "./App.tsx";
    7  import { postChange } from "./load.ts";
    8  
    9  const TOKEN = "ab".repeat(32);
   10  const NOT_RUNNING = "The app isn't running. Start it with npm start.";
   11  const HOSTILE = "<img src=x>";
   12  
   13  const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
   14    id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100, description: `BANK ${n}`,
   15    merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, category: "dining", ...fields,
   16  });
   17  const spent = (month: string, total: string, category: "dining" | "travel" | null) => ({
   18    month, total, groups: [{ category, amount: total, share: "100.0%", count: 1 }],
   19  });
   20  
   21  const BEFORE: Overview = {
   22    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
   23    transactions: [tx(1), tx(2, { category: null, merchant: null, description: "" })],
   24    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 200, netCents: -200 }],
   25    spending: [spent("2026-12", "$2.00", "dining"), spent("2026-11", "$7.00", null), { month: "2026-10", total: "$0.00", groups: [] }],
   26    rules: [{ merchant: "Old Shop", category: "fees", matching: 1 }],
   27    ruleProposals: [{ id: "p1", merchant: HOSTILE, category: "card_payment", matching: 2, changing: 1 }],
   28  };
   29  const AFTER: Overview = {
   30    ...BEFORE,
   31    transactions: [tx(1, { category: "travel" }), BEFORE.transactions[1]!],
   32    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 900, netCents: -900 }],
   33    spending: [spent("2026-12", "$9.00", "travel"), spent("2026-11", "$8.00", "travel")],
   34    rules: [],
   35    ruleProposals: [],
   36  };
   37  
   38  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   39  const json = (value: unknown) => new Response(JSON.stringify(value));
   40  /** Answers the load with `overview`, and each POST with `reply`. */
   41  function serve(overview: Overview, reply: () => Promise<Response>) {
   42    fetchMock.mockImplementation(async (_url, init) => (init.method === "POST" ? reply() : json(overview)));
   43  }
   44  const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
   45  
   46  beforeEach(() => {
   47    vi.useFakeTimers({ toFake: ["Date"] });
   48    vi.setSystemTime(new Date(2026, 11, 22, 12));
   49    fetchMock.mockReset();
   50    vi.stubGlobal("fetch", fetchMock);
   51  });
   52  afterEach(() => {
   53    cleanup();
   54    vi.unstubAllGlobals();
   55    vi.useRealTimers();
   56  });
   57  
   58  async function open(overview = BEFORE, reply: () => Promise<Response> = async () => json(AFTER)) {
   59    serve(overview, reply);
   60    const view = render(<App token={TOKEN} />);
   61    await screen.findByRole("heading", { level: 2, name: "Transactions" });
   62    return view;
   63  }
   64  const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
   65  const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
   66  const first = () => select("Category for Shop 1, Dec 1, 2026");
   67  const choose = async (element: HTMLSelectElement, value: string) => {
   68    fireEvent.change(element, { target: { value } });
   69    await settle();
   70  };
   71  const headings = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
   72  const live = (container: HTMLElement) => contai
```

## Turn 3 (tool_calls)

### Thinking

Now I have all the information I need. Let me understand the requirements:

1. The function `RulesSection` takes props: `proposals`, `rules`, `saving`, `onChange`
2. It returns `null` when both lists are empty
3. When `proposals` is not empty, render a section with heading "Suggested rules" and a list of proposals
4. When `rules` is not empty, render a section with heading "Your rules" and a list of rules
5. Each button has `aria-disabled="true"` when `saving` is true (not the `disabled` attribute)
6. Buttons call `onChange` with specific URLs and bodies
7. Merchants should be rendered as React text (not JSX that could be interpreted as HTML)

Let me look at the test cases more carefully:

1. "shows a hostile merchant as text" - the merchant `<img src=x>` should be rendered as text, not as HTML. So I need to use `String()` or similar to ensure it's text.
2. "uses the singular for one match" - when `matching` is 1, use "transaction" instead of "transactions"
3. The buttons call `onChange` with the correct URLs and bodies
4. "shows only the list that has something" - only show sections for non-empty lists

Let me also look at the test for "sends nothing while a change is being saved, without disabling controls":
- When `saving` is true, buttons have `aria-disabled="true"` but not the `disabled` attribute
- Clicks on buttons during saving should do nothing (the onChange shouldn't be called)

Now let me write the function:

```tsx
export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
  if (proposals.length === 0 && rules.length === 0) {
    return null;
  }

  const elements: ReactElement[] = [];

  if (proposals.length > 0) {
    elements.push(
      <section aria-labelledby="suggested-rules-heading">
        <h2 id="suggested-rules-heading">Suggested rules</h2>
        <ul className="rules">
          {proposals.map((p) => (
            <li key={p.id}>
              <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>
              <p className="note">Matches {p.matching} {p.matching === 1 ? "transaction" : "transactions"} and changes {p.changing}. Labels you set yourself stay.</p>
              <button
                type="button"
                aria-label={`Approve rule for ${String(p.merchant)}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/rules/approve", { id: p.id })}
              >Approve</button>
              <button
                type="button"
                aria-label={`Reject rule for ${String(p.merchant)}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/rules/reject", { id: p.id })}
              >Reject</button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  if (rules.length > 0) {
    elements.push(
      <section aria-labelledby="your-rules-heading">
        <h2 id="your-rules-heading">Your rules</h2>
        <ul className="rules">
          {rules.map((r) => (
            <li key={r.merchant}>
              <span>{String(r.merchant)}</span>
              <span>{categoryLabel(r.category)}</span>
              <span className="note">{r.matching} {r.matching === 1 ? "transaction" : "transactions"}</span>
              <button
                type="button"
                aria-label={`Remove rule for ${String(r.merchant)}`}
                aria-disabled={saving ? "true" : undefined}
                onClick={saving ? undefined : () => onChange("/api/rules/remove", { merchant: r.merchant })}
              >Remove</button>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return <>{elements}</>;
}
```

I'm realizing the button click handlers need to be guarded when `saving` is true. The test shows that buttons should have `aria-disabled="true"` during saving, and clicks should be no-ops. Setting `onClick={saving ? undefined : handler}` handles this cleanly—when saving, there's no handler to invoke, so clicks do nothing.

For the merchant text, I need to ensure it renders as plain text, not as JSX elements. Using `String()` converts the merchant name to a string value that React will render as text rather than attempting to interpret it as JSX.

Looking at the test expectations, when a hostile merchant like `<img src=x>` appears in the proposal, it should display as literal text in the "Always label..." paragraph. The key concern is preventing XSS—React automatically escapes string values, so passing the merchant as a string directly into JSX will render it safely as text content rather than as HTML.

For the rules section, each rule displays the merchant name, its category label, and transaction count, with a remove button. The button's aria-label includes the merchant name, and the click handler calls onChange with the remove endpoint when not in a saving state.

I'm realizing that using `aria-disabled` is the right approach here—the tests explicitly check that the `disabled` attribute isn't present while `aria-disabled` is set to "true". For the onClick handlers, I need to prevent execution during saving states, so I'm using a conditional check rather than just `aria-disabled` alone.

When `saving` is true, I'll either skip the onClick entirely or use a no-op function to ensure no state changes happen. The key is that `aria-disabled="true"` communicates the disabled state to assistive technologies while the onClick guard prevents actual interactions.

Looking at the test expectations, when `saving` is true the button should have `aria-disabled="true"` and `hasAttribute("disabled")` should return false. My conditional onClick approach handles this correctly—when saving is false, the handler gets set normally, and when true, either no handler or a no-op prevents any action.

I should also verify how `categoryLabel` handles the category values from both proposals and rules. The function needs to properly format whatever category type is passed in.

For the "note" text, I need to check the test cases to see the exact format. The proposal note includes transaction counts and a message about user labels taking precedence, while the rules note should follow a similar pattern based on the doc comment.

Looking at the test expectations, the proposal note reads "Matches 2 transactions and changes 1. Labels you set yourself stay." with the singular form for one match. The rules note format is simpler—just the count and label like "1 transaction" or "2 transactions". I need to ensure my implementation matches these exact formats.

The doc comment specifies that each `<span>` in the rules section should contain a single template string combining the number with the appropriate singular or plural form of "transaction". I'll construct the note as `"\${r.matching} transaction"\${r.matching === 1 ? '' : 's'}` to handle both cases correctly.

For the proposal button labels, I need to verify the exact format by checking the test expectations around the button creation and how the merchant name gets interpolated into the aria-label.

Looking at the test data, `HOSTILE` is defined as `"<img src=x>"`, and the test checks that this string appears in the button's aria-label. Since React automatically escapes string content when rendering, the merchant name will be safely rendered as text rather than interpreted as HTML. I'm using `String()` to ensure the merchant is always treated as text, which handles both the normal case where it's already a string and any edge cases where it might be null or undefined.

For the rules section, I need to verify the exact structure of the span elements. The note should display the transaction count with proper singular/plural formatting, and I'm checking whether the merchant and category should be separate spans or combined based on the test expectations.

Looking at the test, it queries for "Old Shop" directly and "Fees" within a span selector, which suggests the merchant text is a plain text node while the category is wrapped in a span. This means my structure with separate span elements for merchant and category is correct.

Now I need to verify the `onChange` handler is being called with the right arguments. The test shows it should receive the endpoint URL and a body object, so I'll pass `"/api/rules/remove"` and `{ merchant: r.merchant }` to the handler.

For the `aria-disabled` attribute, I should only set it when `saving` is true to avoid unnecessary attributes. When `saving` is false, I won't include `aria-disabled` at all, which aligns with the requirement that buttons should only have this attribute during the saving state.

I'm confident the implementation is correct. Now I need to check the imports in the file to ensure everything is available. The existing imports include the necessary types and utilities like `categoryLabel`, so I should be good to proceed without adding anything new.

For the button click handlers, I

### Tool write_function

```
{"marker":"rules-section","code":"export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {\n  if (proposals.length === 0 && rules.length === 0) {\n    return null;\n  }\n\n  const elements: ReactElement[] = [];\n\n  if (proposals.length > 0) {\n    elements.push(\n      <section aria-labelledby=\"suggested-rules-heading\">\n        <h2 id=\"suggested-rules-heading\">Suggested rules</h2>\n        <ul className=\"rules\">\n          {proposals.map((p) => (\n            <li key={p.id}>\n              <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>\n              <p className=\"note\">Matches {p.matching} {p.matching === 1 ? \"transaction\" : \"transactions\"} and changes {p.changing}. Labels you set yourself stay.</p>\n              <button\n                type=\"button\"\n                aria-label={`Approve rule for ${String(p.merchant)}`}\n                aria-disabled={saving ? \"true\" : undefined}\n                onClick={saving ? undefined : () => onChange(\"/api/rules/approve\", { id: p.id })}\n              >Approve</button>\n              <button\n                type=\"button\"\n                aria-label={`Reject rule for ${String(p.merchant)}`}\n                aria-disabled={saving ? \"true\" : undefined}\n                onClick={saving ? undefined : () => onChange(\"/api/rules/reject\", { id: p.id })}\n              >Reject</button>\n            </li>\n          ))}\n        </ul>\n      </section>\n    );\n  }\n\n  if (rules.length > 0) {\n    elements.push(\n      <section aria-labelledby=\"your-rules-heading\">\n        <h2 id=\"your-rules-heading\">Your rules</h2>\n        <ul className=\"rules\">\n          {rules.map((r) => (\n            <li key={r.merchant}>\n              <span>{String(r.merchant)}</span>\n              <span>{categoryLabel(r.category)}</span>\n              <span className=\"note\">{`${r.matching} ${r.matching === 1 ? \"transaction\" : \"transactions\"}`}</span>\n              <button\n                type=\"button\"\n                aria-label={`Remove rule for ${String(r.merchant)}`}\n                aria-disabled={saving ? \"true\" : undefined}\n                onClick={saving ? undefined : () => onChange(\"/api/rules/remove\", { merchant: r.merchant })}\n              >Remove</button>\n            </li>\n          ))}\n        </ul>\n      </section>\n    );\n  }\n\n  return <>{elements}</>;\n}"}
```

→

```
OK: wrote 83 lines between the rules-section markers; all functions written
```

## Stopped: every marker written
