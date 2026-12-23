# patch rules.round-1

target: packages/web/src/RulesSection.tsx
markers: rules-section

## Turn 1 (tool_calls)

### Thinking

Let me analyze the patch brief:

1. Target file: `packages/web/src/RulesSection.tsx`
2. Marker: `rules-section`
3. Current implementation is provided
4. Issues to fix:
   - React warns about missing keys
   - "Your rules" is remounted when the last suggestion goes
   - The merchant span has no class
5. Fix instructions:
   1. Remove the array of elements. Return <>{proposals.length > 0 && (<section ...>...</section>)}{rules.length > 0 && (<section ...>...</section>)}</>.
   2. In "Your rules" rows use <span className="merchant">{merchant}</span>.
   3. Change nothing else (same text, attributes and handlers).

Let me first check the current file to see what's there:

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
   15   * Suggested and approved rules. Returns null when both lists are empty. Otherwise a fragment
   16   * written as <>{proposals.length > 0 && <section>}{rules.length > 0 && <section>}</> (no array),
   17   * so each section keeps its position:
   18   * when `proposals` is not empty:
   19   * <section aria-labelledby="suggested-rules-heading">
   20   *   <h2 id="suggested-rules-heading">Suggested rules</h2>
   21   *   <ul className="rules"> one <li key={id}> per proposal, in order:
   22   *     <p>Always label {merchant} as {categoryLabel(category)}</p>
   23   *     <p className="note">Matches {matching} transactions and changes {changing}. Labels you set yourself stay.</p>
   24   *     (each <p> holds one string; "transaction" instead of "transactions" when matching is 1)
   25   *     <button type="button" aria-label={`Approve rule for ${merchant}`}>Approve</button>
   26   *     <button type="button" aria-label={`Reject rule for ${merchant}`}>Reject</button>
   27   * when `rules` is not empty:
   28   * <section aria-labelledby="your-rules-heading">
   29   *   <h2 id="your-rules-heading">Your rules</h2>
   30   *   <ul className="rules"> one <li key={merchant}> per rule, in order:
   31   *     <span className="merchant">{merchant}</span> <span>{categoryLabel(category)}</span>
   32   *     <span className="note">{"1 transaction" or "<n> transactions"}</span> (one string, matching)
   33   *     <button type="button" aria-label={`Remove rule for ${merchant}`}>Remove</button>
   34   * Buttons call onChange("/api/rules/approve", { id }), onChange("/api/rules/reject", { id }) and
   35   * onChange("/api/rules/remove", { merchant }). While `saving`, every button has
   36   * aria-disabled="true" (never the disabled attribute) and clicks do nothing. Merchants are bank
   37   * text: render them only as React text.
   38   */
   39  export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
   40    if (proposals.length === 0 && rules.length === 0) {
   41      return null;
   42    }
   43  
   44    const elements: ReactElement[] = [];
   45  
   46    if (proposals.length > 0) {
   47      elements.push(
   48        <section aria-labelledby="suggested-rules-heading">
   49          <h2 id="suggested-rules-heading">Suggested rules</h2>
   50          <ul className="rules">
   51            {proposals.map((p) => (
   52              <li key={p.id}>
   53                <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>
   54                <p className="note">Matches {p.matching} {p.matching === 1 ? "transaction" : "transactions"} and changes {p.changing}. Labels you set yourself stay.</p>
   55                <button
   56                  type="button"
   57                  aria-label={`Approve rule for ${String(p.merchant)}`}
   58                  aria-disabled={saving ? "true" : undefined}
   59                  onClick={saving ? undefined : () => onChange("/api/rules/approve", { id: p.id })}
   60                >Approve</button>
   61                <button
   62                  type="button"
   63                  aria-label={`Reject rule for ${String(p.merchant)}`}
   64                  aria-disabled={saving ? "true" : undefined}
   65                  onClick={saving ? undefined : () => onChange("/api/rules/reject", { id: p.id })}
   66                >Reject</button>
   67              </li>
   68            ))}
   69          </ul>
   70        </section>
   71      );
   7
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
    8  import { RulesSection } from "./RulesSection.tsx";
    9  import { SaveStatus } from "./SaveStatus.tsx";
   10  import { SpendingSection } from "./SpendingSection.tsx";
   11  
   12  const TOKEN = "ab".repeat(32);
   13  const NOT_RUNNING = "The app isn't running. Start it with npm start.";
   14  const HOSTILE = "<img src=x>";
   15  
   16  const tx = (n: number, fields: Partial<OverviewTransaction> = {}): OverviewTransaction => ({
   17    id: `t${n}`, accountId: "chk", date: "2026-12-01", amountCents: -100, description: `BANK ${n}`,
   18    merchant: `Shop ${n}`, pending: false, pendingTransactionId: null, category: "dining", ...fields,
   19  });
   20  const spent = (month: string, total: string, category: "dining" | "travel" | null) => ({
   21    month, total, groups: [{ category, amount: total, share: "100.0%", count: 1 }],
   22  });
   23  
   24  const BEFORE: Overview = {
   25    accounts: [{ id: "chk", name: "Everyday", institution: "B", type: "checking", balanceCents: 1, creditLimitCents: null }],
   26    transactions: [tx(1), tx(2, { category: null, merchant: null, description: "" })],
   27    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 200, netCents: -200 }],
   28    spending: [spent("2026-12", "$2.00", "dining"), spent("2026-11", "$7.00", null), { month: "2026-10", total: "$0.00", groups: [] }],
   29    rules: [{ merchant: "Old Shop", category: "fees", matching: 1 }],
   30    ruleProposals: [{ id: "p1", merchant: HOSTILE, category: "card_payment", matching: 2, changing: 1 }],
   31  };
   32  const AFTER: Overview = {
   33    ...BEFORE,
   34    transactions: [tx(1, { category: "travel" }), BEFORE.transactions[1]!],
   35    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 900, netCents: -900 }],
   36    spending: [spent("2026-12", "$9.00", "travel"), spent("2026-11", "$8.00", "travel")],
   37    rules: [],
   38    ruleProposals: [],
   39  };
   40  
   41  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   42  const json = (value: unknown) => new Response(JSON.stringify(value));
   43  /** Answers the load with `overview`, and each POST with `reply`. */
   44  function serve(overview: Overview, reply: () => Promise<Response>) {
   45    fetchMock.mockImplementation(async (_url, init) => (init.method === "POST" ? reply() : json(overview)));
   46  }
   47  const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
   48  
   49  beforeEach(() => {
   50    vi.useFakeTimers({ toFake: ["Date"] });
   51    vi.setSystemTime(new Date(2026, 11, 22, 12));
   52    fetchMock.mockReset();
   53    vi.stubGlobal("fetch", fetchMock);
   54  });
   55  afterEach(() => {
   56    cleanup();
   57    vi.unstubAllGlobals();
   58    vi.useRealTimers();
   59  });
   60  
   61  async function open(overview = BEFORE, reply: () => Promise<Response> = async () => json(AFTER)) {
   62    serve(overview, reply);
   63    const view = render(<App token={TOKEN} />);
   64    await screen.findByRole("heading", { level: 2, name: "Transactions" });
   65    return view;
   66  }
   67  const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
   68  const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
   69  const first = () => select("Category for Shop 1, Dec 1, 2026");
   70  const choose = async (element: HTMLSelectElement, value: string) => {
   71    fireEvent.change(element, { target: { value } });
   72    await 
```

## Turn 2 (tool_calls)

### Thinking

Now I understand the requirements. Looking at the test "keeps Your rules in place when the last suggestion goes, without key warnings" on line 244-255, it's checking that:
1. When proposals change from non-empty to empty, the "Your rules" section stays in place (same DOM node)
2. No React key warnings are logged

The current implementation uses an array `elements` which gets spread into a fragment `<>{elements}</>`. This causes React to see the elements as a new array each time, which can cause remounting issues.

The fix instructions say:
1. Remove the array of elements. Return <>{proposals.length > 0 && (<section ...>...</section>)}{rules.length > 0 && (<section ...>...</section>)}</>.
2. In "Your rules" rows use <span className="merchant">{merchant}</span>.
3. Change nothing else (same text, attributes and handlers).

So I need to:
1. Replace the `elements` array approach with inline conditional rendering
2. Add `className="merchant"` to the merchant span in the "Your rules" section
3. Keep everything else the same

Let me write the corrected function:

```tsx
export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {
  if (proposals.length === 0 && rules.length === 0) {
    return null;
  }

  return (
    <>
      {proposals.length > 0 && (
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
      )}
      {rules.length > 0 && (
        <section aria-labelledby="your-rules-heading">
          <h2 id="your-rules-heading">Your rules</h2>
          <ul className="rules">
            {rules.map((r) => (
              <li key={r.merchant}>
                <span className="merchant">{String(r.merchant)}</span>
                <span>{categoryLabel(r.category)}</span>
                <span className="note">{`${r.matching} ${r.matching === 1 ? "transaction" : "transactions"}`}</span>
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
      )}
    </>
  );
}
```

Wait, I need to check the test at line 260: `expect(screen.getByText("Old Shop").className).toBe("merchant");`

This confirms the merchant span needs `className="merchant"`.

Let me verify my understanding of the fix:
1. Remove the `elements` array and return a fragment with inline conditionals
2. Add `className="merchant"` to the merchant span

The current code has:
```tsx
<span>{String(r.merchant)}</span>
```

It should be:
```tsx
<span className="merchant">{String(r.merchant)}</span>
```

Let me write the complete corrected function now.

### Tool write_function

```
{"marker":"rules-section","code":"export function RulesSection({ proposals, rules, saving, onChange }: Props): ReactElement | null {\n  if (proposals.length === 0 && rules.length === 0) {\n    return null;\n  }\n\n  return (\n    <>\n      {proposals.length > 0 && (\n        <section aria-labelledby=\"suggested-rules-heading\">\n          <h2 id=\"suggested-rules-heading\">Suggested rules</h2>\n          <ul className=\"rules\">\n            {proposals.map((p) => (\n              <li key={p.id}>\n                <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>\n                <p className=\"note\">Matches {p.matching} {p.matching === 1 ? \"transaction\" : \"transactions\"} and changes {p.changing}. Labels you set yourself stay.</p>\n                <button\n                  type=\"button\"\n                  aria-label={`Approve rule for ${String(p.merchant)}`}\n                  aria-disabled={saving ? \"true\" : undefined}\n                  onClick={saving ? undefined : () => onChange(\"/api/rules/approve\", { id: p.id })}\n                >Approve</button>\n                <button\n                  type=\"button\"\n                  aria-label={`Reject rule for ${String(p.merchant)}`}\n                  aria-disabled={saving ? \"true\" : undefined}\n                  onClick={saving ? undefined : () => onChange(\"/api/rules/reject\", { id: p.id })}\n                >Reject</button>\n              </li>\n            ))}\n          </ul>\n        </section>\n      )}\n      {rules.length > 0 && (\n        <section aria-labelledby=\"your-rules-heading\">\n          <h2 id=\"your-rules-heading\">Your rules</h2>\n          <ul className=\"rules\">\n            {rules.map((r) => (\n              <li key={r.merchant}>\n                <span className=\"merchant\">{String(r.merchant)}</span>\n                <span>{categoryLabel(r.category)}</span>\n                <span className=\"note\">{`${r.matching} ${r.matching === 1 ? \"transaction\" : \"transactions\"}`}</span>\n                <button\n                  type=\"button\"\n                  aria-label={`Remove rule for ${String(r.merchant)}`}\n                  aria-disabled={saving ? \"true\" : undefined}\n                  onClick={saving ? undefined : () => onChange(\"/api/rules/remove\", { merchant: r.merchant })}\n                >Remove</button>\n              </li>\n            ))}\n          </ul>\n        </section>\n      )}\n    </>\n  );\n}"}
```

→

```
OK: wrote 80 lines between the rules-section markers; all functions written
```

## Stopped: every marker written
