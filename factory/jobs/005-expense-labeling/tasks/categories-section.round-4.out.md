# implement categories-section.round-4

target: packages/web/src/CategoriesSection.tsx
markers: categories-section

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand its current state and imports.

### Tool read_file

```
{"path":"packages/web/src/CategoriesSection.tsx"}
```

→

```
    1  import { MAX_CATEGORY_NAME } from "@finapp/shared/categories";
    2  import type { Category } from "@finapp/shared/schemas";
    3  import { useEffect, useState, type ReactElement } from "react";
    4  import type { Change } from "./changes.ts";
    5  
    6  // FACTORY:BEGIN categories-section
    7  /**
    8   * The user's own categories and a form to create one:
    9   * <section aria-labelledby="categories-heading">
   10   *   <h2 id="categories-heading">Your categories</h2>
   11   *   <p className="note">The built-in categories are always available too.</p>
   12   *   when `categories` is not empty: <ul className="categories" aria-label="Your categories"> with
   13   *     one <li key={name}>{name}</li> each, in order
   14   *   <form className="add-category">
   15   *     <label>New category <input value={name} maxLength={MAX_CATEGORY_NAME} ...></label>
   16   *     <button type="submit">Add category</button>
   17   * Submitting (preventDefault) calls onChange("/api/categories/add", { name }) unless `saving` or
   18   * the name is blank. While `saving` the button has aria-disabled="true" (never disabled). The
   19   * input keeps its text until the number of categories changes (useEffect on categories.length),
   20   * so a refused name can be corrected. Names are shown only as React text.
   21   */
   22  export function CategoriesSection({
   23    categories,
   24    saving,
   25    onChange,
   26  }: {
   27    categories: Category[];
   28    saving: boolean;
   29    onChange: Change;
   30  }): ReactElement {
   31    throw new Error("not implemented");
   32  }
   33  // FACTORY:END categories-section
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
   27    categories: [],
   28    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 200, netCents: -200 }],
   29    spending: [spent("2026-12", "$2.00", "dining"), spent("2026-11", "$7.00", null), { month: "2026-10", total: "$0.00", groups: [] }],
   30    rules: [{ merchant: "Old Shop", category: "fees", matching: 1 }],
   31    ruleProposals: [{ id: "p1", merchant: HOSTILE, category: "card_payment", matching: 2, changing: 1 }],
   32  };
   33  const AFTER: Overview = {
   34    ...BEFORE,
   35    transactions: [tx(1, { category: "travel" }), BEFORE.transactions[1]!],
   36    categories: [],
   37    cashFlow: [{ month: "2026-12", inCents: 0, outCents: 900, netCents: -900 }],
   38    spending: [spent("2026-12", "$9.00", "travel"), spent("2026-11", "$8.00", "travel")],
   39    rules: [],
   40    ruleProposals: [],
   41  };
   42  
   43  const fetchMock = vi.fn<(input: string, init: RequestInit) => Promise<Response>>();
   44  const json = (value: unknown) => new Response(JSON.stringify(value));
   45  /** Answers the load with `overview`, and each POST with `reply`. */
   46  function serve(overview: Overview, reply: () => Promise<Response>) {
   47    fetchMock.mockImplementation(async (_url, init) => (init.method === "POST" ? reply() : json(overview)));
   48  }
   49  const posts = () => fetchMock.mock.calls.filter(([, init]) => init.method === "POST");
   50  
   51  beforeEach(() => {
   52    vi.useFakeTimers({ toFake: ["Date"] });
   53    vi.setSystemTime(new Date(2026, 11, 22, 12));
   54    fetchMock.mockReset();
   55    vi.stubGlobal("fetch", fetchMock);
   56  });
   57  afterEach(() => {
   58    cleanup();
   59    vi.unstubAllGlobals();
   60    vi.useRealTimers();
   61  });
   62  
   63  async function open(overview = BEFORE, reply: () => Promise<Response> = async () => json(AFTER)) {
   64    serve(overview, reply);
   65    const view = render(<App token={TOKEN} />);
   66    await screen.findByRole("heading", { level: 2, name: "Transactions" });
   67    return view;
   68  }
   69  const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 0)); });
   70  const select = (name: string) => screen.getByRole("combobox", { name }) as HTMLSelectElement;
   71  const first = () => select("Category for Shop 1, Dec 1, 2026");
   72  const choose = async (element: HTMLSelectElement, value: string) => {
   73    fireEvent.chang
```

## Turn 2 (tool_calls)

### Thinking

Now I have a good understanding of the tests. Let me analyze the test cases for "the user's own categories":

1. **"lists them as text and offers them on every transaction"**: 
   - Renders categories in a `<ul className="categories" aria-label="Your categories">` with `<li key={name}>{name}</li>` each.
   - Names are shown as text only (no HTML rendering - `<b>x</b>` is shown literally).
   - The `input()` function gets a textbox with name "New category".
   - The `add()` function clicks a button with name "Add category".

2. **"adds one, then empties the box"**:
   - Clicking "Add category" submits the form.
   - If the name is blank (e.g., "  "), it should NOT submit.
   - Submitting calls `onChange("/api/categories/add", { name })`.
   - After a successful add, the input value is cleared (to "").
   - The input keeps its text when the name is refused (next test).

3. **"keeps the name when it is refused"**:
   - When the server returns an error, the input value stays as typed.
   - An error message is shown in an alert.

4. **"sends nothing while saving"**:
   - While `saving` is true, clicking "Add category" does nothing.
   - The button has `aria-disabled="true"`.

Let me also check the `onChange` type and how error messages are displayed. Looking at the test, when there's an error, it shows `screen.getByRole("alert").textContent` with the error message. This seems to be handled by the parent `App` component through the `SaveStatus` component.

Let me look at how other sections handle this pattern. Let me check the RulesSection for reference.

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
   44    return (
   45      <>
   46        {proposals.length > 0 && (
   47          <section aria-labelledby="suggested-rules-heading">
   48            <h2 id="suggested-rules-heading">Suggested rules</h2>
   49            <ul className="rules">
   50              {proposals.map((p) => (
   51                <li key={p.id}>
   52                  <p>Always label {String(p.merchant)} as {categoryLabel(p.category)}</p>
   53                  <p className="note">Matches {p.matching} {p.matching === 1 ? "transaction" : "transactions"} and changes {p.changing}. Labels you set yourself stay.</p>
   54                  <button
   55                    type="button"
   56                    aria-label={`Approve rule for ${String(p.merchant)}`}
   57                    aria-disabled={saving ? "true" : undefined}
   58                    onClick={saving ? undefined : () => onChange("/api/rules/approve", { id: p.id })}
   59                  >Approve</button>
   60                  <button
   61                    type="button"
   62                    aria-label={`Reject rule for ${String(p.merchant)}`}
   63                    aria-disabled={saving ? "true" : undefined}
   64                    onClick={saving ? undefined : () => onChange("/api/rules/reject", { id: p.id })}
   65                  >Reject</button>
   66                </li>
   67              ))}
   68            </ul>
   69          </section>
   70        )}
 
```

## Turn 3 (tool_calls)

### Thinking

Now I understand the pattern. Let me also check the `changes.ts` file to understand the `Change` type better.

### Tool read_file

```
{"path":"packages/web/src/changes.ts"}
```

→

```
    1  // Saving the user's changes, one at a time, and saying how it went.
    2  import type { Overview } from "@finapp/shared/overview";
    3  import { useRef, useState } from "react";
    4  import { postChange } from "./load.ts";
    5  
    6  /** Sends one change to the server: a path such as "/api/label" and its JSON body. */
    7  export type Change = (path: string, body: unknown) => void;
    8  
    9  export type SaveState =
   10    | { status: "idle" }
   11    | { status: "saving" }
   12    | { status: "saved" }
   13    | { status: "error"; message: string };
   14  
   15  // FACTORY:BEGIN use-changes
   16  /**
   17   * A React hook. `save` starts as { status: "idle" }. `change(path, body)`:
   18   * - does nothing if `token` is null, or while an earlier change is still being saved (track that
   19   *   with a useRef flag, so two calls before a re-render still send only one request);
   20   * - else sets save to "saving" and calls postChange(token, path, body). When it resolves, clears
   21   *   the flag and: "loaded": onOverview(overview), save "saved"; "locked": onLocked(), save "idle";
   22   *   "error": save { status: "error", message }.
   23   * The next change replaces an error.
   24   */
   25  export function useChanges(
   26    token: string | null,
   27    onOverview: (overview: Overview) => void,
   28    onLocked: () => void,
   29  ): { save: SaveState; change: Change } {
   30    const [save, setSave] = useState<SaveState>({ status: "idle" });
   31    const savingRef = useRef(false);
   32  
   33    const change: Change = (path, body) => {
   34      if (token === null || savingRef.current) return;
   35      savingRef.current = true;
   36      setSave({ status: "saving" });
   37      postChange(token, path, body).then((result) => {
   38        savingRef.current = false;
   39        if (result.status === "loaded") {
   40          onOverview(result.overview);
   41          setSave({ status: "saved" });
   42        } else if (result.status === "locked") {
   43          onLocked();
   44          setSave({ status: "idle" });
   45        } else if (result.status === "error") {
   46          setSave({ status: "error", message: result.message });
   47        }
   48      });
   49    };
   50  
   51    return { save, change };
   52  }
   53  // FACTORY:END use-changes
```

## Turn 4 (tool_calls)

### Thinking

Now I have all the context I need. Let me analyze the test cases more carefully:

1. **"lists them as text and offers them on every transaction"**:
   - Categories should be rendered as `<li key={name}>{name}</li>` in a `<ul className="categories" aria-label="Your categories">`.
   - Names shown as text only (no HTML).

2. **"adds one, then empties the box"**:
   - `input()` gets a textbox with name "New category".
   - `add()` clicks button "Add category".
   - Submitting calls `onChange("/api/categories/add", { name })`.
   - If name is blank (whitespace only), don't submit.
   - After successful add, input value is cleared.
   - After a refused name, the input keeps its text.

3. **"keeps the name when it is refused"**:
   - When server returns error, input value stays.

4. **"sends nothing while saving"**:
   - While `saving` is true, clicking "Add category" does nothing.
   - Button has `aria-disabled="true"`.

The key behavior:
- The input keeps its text until the number of categories changes (useEffect on categories.length).
- So we need a `useEffect` that clears the input name when `categories.length` changes.
- The `name` state starts empty and is controlled by the input.

Let me write the implementation:

```tsx
export function CategoriesSection({
  categories,
  saving,
  onChange,
}: {
  categories: Category[];
  saving: boolean;
  onChange: Change;
}): ReactElement {
  const [name, setName] = useState("");

  useEffect(() => {
    setName("");
  }, [categories.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || name.trim() === "") return;
    onChange("/api/categories/add", { name });
  };

  return (
    <section aria-labelledby="categories-heading">
      <h2 id="categories-heading">Your categories</h2>
      <p className="note">The built-in categories are always available too.</p>
      {categories.length > 0 && (
        <ul className="categories" aria-label="Your categories">
          {categories.map((cat) => (
            <li key={cat}>{cat}</li>
          ))}
        </ul>
      )}
      <form className="add-category" onSubmit={handleSubmit}>
        <label>
          New category{" "}
          <input
            value={name}
            maxLength={MAX_CATEGORY_NAME}
            onChange={(e) => setName(e.target.value)}
            aria-label="New category"
          />
        </label>
        <button
          type="submit"
          aria-disabled={saving ? "true" : undefined}
        >
          Add category
        </button>
      </form>
    </section>
  );
}
```

Wait, let me re-check the test more carefully:

Test "adds one, then empties the box":
```tsx
await open(BEFORE, async () => json({ ...BEFORE, categories: ["Kids"] }));
add();
fireEvent.change(input(), { target: { value: "  " } });
add();
await settle();
expect(posts()).toHaveLength(0);
fireEvent.change(input(), { target: { value: "Kids" } });
add();
await settle();
expect(posts().map(([url, init]) => [url, JSON.parse(init.body as string)])).toEqual([["/api/categories/add", { name: "Kids" }]]);
expect(input().value).toBe("");
expect(first().options).toHaveLength(19);
```

So the sequence is:
1. Initially categories is [] (from BEFORE).
2. First `add()` - input is empty, so nothing happens (name is blank).
3. Change input to "  " (whitespace only).
4. Second `add()` - name is blank (trimmed), so nothing happens.
5. Change input to "Kids".
6. Third `add()` - submit, expects POST to `/api/categories/add` with `{ name: "Kids" }`.
7. After successful add, input value is cleared to "".

The reply returns `{ ...BEFORE, categories: ["Kids"] }`, so the categories list now has one item. The `useEffect` on `categories.length` will clear the input.

Wait, but the test says `expect(input().value).toBe("")` - this should happen either from the `useEffect` or from clearing after submit. Let me re-read the spec:

"The input keeps its text until the number of categories changes (useEffect on categories.length), so a refused name can be corrected."

So the input is cleared by the `useEffect` when `categories.length` changes. This means after a successful add, the server returns the new categories list, the component re-renders with the new length, and the `useEffect` clears the input.

But wait, what about the case where the name is blank from the start? The test does:
1. `add()` - input is empty string. `name.trim() === ""` is true, so nothing happens.
2. Change to "  ". `name.trim() === ""` is true, so nothing happens.
3. Change to "Kids". Submit, calls `onChange`.

This looks correct.

Now let me also verify the "keeps the name when it is refused" test:
```tsx
await open(BEFORE, async () => new Response("You already have that category.", { status: 400 }));
fireEvent.change(input(), { target: { value: "Kids" } });
add();
await settle();
expect(input().value).toBe("Kids");
expect(screen.getByRole("alert").textContent).toContain("You already have that category.");
```

When the server returns an error, the categories list doesn't change, so `categories.length` stays the same, and the `useEffect` doesn't fire. The input keeps its value. The error is displayed via the `SaveStatus` component in the parent.

This all looks correct. Let me also verify the "sends nothing while saving" test:
```tsx
await open(BEFORE, () => new Promise<Response>(() => {}));
await choose(first(), "travel");
fireEvent.change(input(), { target: { value: "Kids" } });
add();
expect(screen.getByRole("button", { name: "Add category" }).getAttribute("aria-disabled")).toBe("true");
expect(posts()).toHaveLength(1);
```

The `choose(first(), "travel")` triggers a category change, which starts saving. This sets `saving` to true. Then the user tries to add a category, but since `saving` is true, nothing happens. The button has `aria-disabled="true"`.

This is correct.

Now let me write the final implementation. I need to make sure the input has `aria-label="New category"` since the test uses `screen.getByRole("textbox", { name: "New category" })`.

Actually, looking at the test more carefully:
```tsx
const input = () => screen.getByRole("textbox", { name: "New category" }) as HTMLInputElement;
```

So the input needs `aria-label="New category"`.

Let me also double-check the form structure. The doc says:
```
<form className="add-category">
  <label>New category <input value={name} maxLength={MAX_CATEGORY_NAME} ...></label>
  <button type="submit">Add category</button>
```

So the label wraps the text "New category " and the input. The button is a sibling.

Let me write the final code:

```tsx
export function CategoriesSection({
  categories,
  saving,
  onChange,
}: {
  categories: Category[];
  saving: boolean;
  onChange: Change;
}): ReactElement {
  const [name, setName] = useState("");

  useEffect(() => {
    setName("");
  }, [categories.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || name.trim() === "") return;
    onChange("/api/categories/add", { name });
  };

  return (
    <section aria-labelledby="categories-heading">
      <h2 id="categories-heading">Your categories</h2>
      <p className="note">The built-in categories are always available too.</p>
      {categories.length > 0 && (
        <ul className="categories" aria-label="Your categories">
          {categories.map((cat) => (
            <li key={cat}>{cat}</li>
          ))}
        </ul>
      )}
      <form className="add-category" onSubmit={handleSubmit}>
        <label>
          New category{" "}
          <input
            value={name}
            maxLength={MAX_CATEGORY_NAME}
            onChange={(e) => setName(e.target.value)}
            aria-label="New category"
          />
        </label>
        <button
          type="submit"
          aria-disabled={saving ? "true" : undefined}
        >
          Add category
        </button

### Tool write_function

```
{"marker":"categories-section","code":"// FACTORY:BEGIN categories-section\n/**\n * The user's own categories and a form to create one:\n * <section aria-labelledby=\"categories-heading\">\n *   <h2 id=\"categories-heading\">Your categories</h2>\n *   <p className=\"note\">The built-in categories are always available too.</p>\n *   when `categories` is not empty: <ul className=\"categories\" aria-label=\"Your categories\"> with\n *     one <li key={name}>{name}</li> each, in order\n *   <form className=\"add-category\">\n *     <label>New category <input value={name} maxLength={MAX_CATEGORY_NAME} ...></label>\n *     <button type=\"submit\">Add category</button>\n * Submitting (preventDefault) calls onChange(\"/api/categories/add\", { name }) unless `saving` or\n * the name is blank. While `saving` the button has aria-disabled=\"true\" (never disabled). The\n * input keeps its text until the number of categories changes (useEffect on categories.length),\n * so a refused name can be corrected. Names are shown only as React text.\n */\nexport function CategoriesSection({\n  categories,\n  saving,\n  onChange,\n}: {\n  categories: Category[];\n  saving: boolean;\n  onChange: Change;\n}): ReactElement {\n  const [name, setName] = useState(\"\");\n\n  useEffect(() => {\n    setName(\"\");\n  }, [categories.length]);\n\n  const handleSubmit = (e: React.FormEvent) => {\n    e.preventDefault();\n    if (saving || name.trim() === \"\") return;\n    onChange(\"/api/categories/add\", { name });\n  };\n\n  return (\n    <section aria-labelledby=\"categories-heading\">\n      <h2 id=\"categories-heading\">Your categories</h2>\n      <p className=\"note\">The built-in categories are always available too.</p>\n      {categories.length > 0 && (\n        <ul className=\"categories\" aria-label=\"Your categories\">\n          {categories.map((cat) => (\n            <li key={cat}>{cat}</li>\n          ))}\n        </ul>\n      )}\n      <form className=\"add-category\" onSubmit={handleSubmit}>\n        <label>\n          New category{\" \"}\n          <input\n            value={name}\n            maxLength={MAX_CATEGORY_NAME}\n            onChange={(e) => setName(e.target.value)}\n            aria-label=\"New category\"\n          />\n        </label>\n        <button\n          type=\"submit\"\n          aria-disabled={saving ? \"true\" : undefined}\n        >\n          Add category\n        </button>\n      </form>\n    </section>\n  );\n}\n// FACTORY:END categories-section"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 5 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from the code I write. The markers are just boundaries for the tool.

### Tool write_function

```
{"marker":"categories-section","code":"/**\n * The user's own categories and a form to create one:\n * <section aria-labelledby=\"categories-heading\">\n *   <h2 id=\"categories-heading\">Your categories</h2>\n *   <p className=\"note\">The built-in categories are always available too.</p>\n *   when `categories` is not empty: <ul className=\"categories\" aria-label=\"Your categories\"> with\n *     one <li key={name}>{name}</li> each, in order\n *   <form className=\"add-category\">\n *     <label>New category <input value={name} maxLength={MAX_CATEGORY_NAME} ...></label>\n *     <button type=\"submit\">Add category</button>\n * Submitting (preventDefault) calls onChange(\"/api/categories/add\", { name }) unless `saving` or\n * the name is blank. While `saving` the button has aria-disabled=\"true\" (never disabled). The\n * input keeps its text until the number of categories changes (useEffect on categories.length),\n * so a refused name can be corrected. Names are shown only as React text.\n */\nexport function CategoriesSection({\n  categories,\n  saving,\n  onChange,\n}: {\n  categories: Category[];\n  saving: boolean;\n  onChange: Change;\n}): ReactElement {\n  const [name, setName] = useState(\"\");\n\n  useEffect(() => {\n    setName(\"\");\n  }, [categories.length]);\n\n  const handleSubmit = (e: React.FormEvent) => {\n    e.preventDefault();\n    if (saving || name.trim() === \"\") return;\n    onChange(\"/api/categories/add\", { name });\n  };\n\n  return (\n    <section aria-labelledby=\"categories-heading\">\n      <h2 id=\"categories-heading\">Your categories</h2>\n      <p className=\"note\">The built-in categories are always available too.</p>\n      {categories.length > 0 && (\n        <ul className=\"categories\" aria-label=\"Your categories\">\n          {categories.map((cat) => (\n            <li key={cat}>{cat}</li>\n          ))}\n        </ul>\n      )}\n      <form className=\"add-category\" onSubmit={handleSubmit}>\n        <label>\n          New category{\" \"}\n          <input\n            value={name}\n            maxLength={MAX_CATEGORY_NAME}\n            onChange={(e) => setName(e.target.value)}\n            aria-label=\"New category\"\n          />\n        </label>\n        <button\n          type=\"submit\"\n          aria-disabled={saving ? \"true\" : undefined}\n        >\n          Add category\n        </button>\n      </form>\n    </section>\n  );\n}"}
```

→

```
OK: wrote 67 lines between the categories-section markers; all functions written
```

## Stopped: every marker written
