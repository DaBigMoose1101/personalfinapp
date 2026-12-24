# implement MetricsSection.tsx-5

target: packages/web/src/MetricsSection.tsx
markers: metric-form

## Turn 1 (tool_calls)

### Thinking

Let me analyze the requirements for the `MetricForm` component:

1. It's a controlled form with various inputs:
   - Name (text input)
   - Calculate (select with options: sum, average, count, ratio, change)
   - Of (select with options: in, out, net)
   - As a share of (select, only when Calculate is "ratio", options: in, out)
   - Group by (select with options: none, month, category, merchant)
   - Category (select with options: "", then CATEGORIES except transfer/card_payment/loan_payment, then categories from props)
   - Merchant (select with options: "", then distinct non-null cleanMerchant(tx.merchant) from transactions, sorted)
   - Months (text input, inputMode="numeric")
   - Only full months (checkbox)
   - Submit button

2. Validation:
   - Name: not empty, <= 60 chars, cleanBankText(name) === name
   - Months: digits only, 1-36
   - Show errors with specific IDs and aria attributes

3. Submit behavior:
   - Call onChange with the metric spec
   - ratioTo only for "ratio"
   - category and merchant only when not ""
   - Keep values after submit
   - Reset when a metric with the submitted name appears in metrics

4. State management:
   - Use React state for all controls
   - Reset logic when metrics change

Let me write the component:

```tsx
function MetricForm({ metrics, categories, transactions, saving, onChange }: FormProps): ReactElement {
  const [name, setName] = useState("");
  const [operation, setOperation] = useState<"sum" | "average" | "count" | "ratio" | "change">("sum");
  const [of, setOf] = useState<"in" | "out" | "net">("out");
  const [ratioTo, setRatioTo] = useState<"in" | "out">("in");
  const [groupBy, setGroupBy] = useState<"none" | "month" | "category" | "merchant">("none");
  const [category, setCategory] = useState("");
  const [merchant, setMerchant] = useState("");
  const [months, setMonths] = useState("3");
  const [fullMonths, setFullMonths] = useState(true);
  const [submittedName, setSubmittedName] = useState<string | null>(null);

  const nameId = useId();
  const monthsId = useId();

  // Reset when a metric with the submitted name appears
  useEffect(() => {
    if (submittedName && metrics.some(m => m.spec.name === submittedName)) {
      setName("");
      setOperation("sum");
      setOf("out");
      setRatioTo("in");
      setGroupBy("none");
      setCategory("");
      setMerchant("");
      setMonths("3");
      setFullMonths(true);
      setSubmittedName(null);
    }
  }, [metrics, submittedName]);

  // Validate groupBy based on operation and of
  useEffect(() => {
    const allowed = allowedGroupings(operation, of);
    if (!allowed.includes(groupBy)) {
      setGroupBy("none");
    }
  }, [operation, of]);

  // Compute distinct merchants
  const merchants = Array.from(new Set(transactions.map(t => cleanMerchant(t.merchant)).filter(Boolean) as string[])).sort();
  
  // Compute allowed categories
  const allowedCategories = CATEGORIES.filter(c => c !== "transfer" && c !== "card_payment" && c !== "loan_payment");
  const allCategories = [...allowedCategories, ...categories.map(c => c.id)];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmedName = name.trim();
    const trimmedMonths = months.trim();

    const nameBad = !trimmedName || trimmedName.length > 60 || cleanBankText(trimmedName) !== trimmedName;
    const monthsBad = !/^\d+$/.test(trimmedMonths) || parseInt(trimmedMonths, 10) < 1 || parseInt(trimmedMonths, 10) > 36;

    if (nameBad || monthsBad) {
      if (nameBad) {
        setSubmittedName(null); // Don't track invalid submission
      }
      return;
    }

    const monthsNum = parseInt(trimmedMonths, 10);

    const payload: MetricSpec = {
      name: trimmedName,
      operation,
      of,
      groupBy,
      months: monthsNum,
      fullMonths,
    };

    if (operation === "ratio") {
      payload.ratioTo = ratioTo;
    }

    if (category) {
      payload.category = category;
    }

    if (merchant) {
      payload.merchant = merchant;
    }

    onChange("/api/metrics/add", payload);
    setSubmittedName(trimmedName);
  };

  return (
    <details>
      <summary>Add a metric</summary>
      <form className="plan-form" noValidate onSubmit={handleSubmit}>
        <label>
          Name
          <input
            type="text"
            value={name}
            onChange={e => setName(e.target.value)}
            aria-invalid={nameBad ? "true" : undefined}
            aria-describedby={nameBad ? nameId : undefined}
          />
        </label>
        {nameBad && <p role="alert" id={nameId}>{BAD_NAME}</p>}

        <label>
          Calculate
          <select value={operation} onChange={e => setOperation(e.target.value as typeof operation)}>
            <option value="sum">Total</option>
            <option value="average">Average per month</option>
            <option value="count">Number of transactions</option>
            <option value="ratio">Share</option>
            <option value="change">Change</option>
          </select>
        </label>

        <label>
          Of
          <select value={of} onChange={e => setOf(e.target.value as typeof of)}>
            <option value="in">Money in</option>
            <option value="out">Money out</option>
            <option value="net">Net</option>
          </select>
        </label>

        {operation === "ratio" && (
          <label>
            As a share of
            <select value={ratioTo} onChange={e => setRatioTo(e.target.value as typeof ratioTo)}>
              <option value="in">All money in</option>
              <option value="out">All money out</option>
            </select>
          </label>
        )}

        <label>
          Group by
          <select value={groupBy} onChange={e => setGroupBy(e.target.value as typeof groupBy)}>
            <option value="none">Nothing</option>
            <option value="month">Month</option>
            <option value="category">Category</option>
            <option value="merchant">Merchant</option>
          </select>
        </label>

        <label>
          Category
          <select value={category} onChange={e => setCategory(e.target.value)}>
            <option value="">All</option>
            {allowedCategories.map(c => (
              <option key={c} value={c}>{categoryLabel(c)}</option>
            ))}
            {categories.map(c => (
              <option key={c.id} value={c.id}>{categoryLabel(c.id)}</option>
            ))}
          </select>
        </label>

        <label>
          Merchant
          <select value={merchant} onChange={e => setMerchant(e.target.value)}>
            <option value="">All</option>
            {merchants.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
        </label>

        <label>
          Months
          <input
            type="text"
            inputMode="numeric"
            value={months}
            onChange={e => setMonths(e.target.value)}
            aria-invalid={monthsBad ? "true" : undefined}
            aria-describedby={monthsBad ? monthsId : undefined}
          />
        </label>
        {monthsBad && <p role="alert" id={monthsId}>{BAD_MONTHS}</p>}

        <label>
          Only full months
          <input
            type="checkbox"
            checked={fullMonths}
            onChange={e => setFullMonths(e.target.checked)}
          />
        </label>

        <button type="submit" aria-disabled={saving ? "true" : undefined}>
          Add metric
        </button>
      </form>
    </details>
  );
}
```

Wait, I need to reconsider the validation logic. The errors should be recomputed on each submit, so I should calculate `nameBad` and `monthsBad` inside the submit handler and display them. But the inputs need to show the error state too.

Actually, looking at the error markup pattern more carefully:

### Tool write_function

```
{"marker":"metric-form","code":"// FACTORY:BEGIN metric-form\n/**\n * A closed <details><summary>Add a metric</summary> holding\n * <form className=\"plan-form\" noValidate>. Each control is inside its own <label> whose text is the\n * accessible name. In order:\n * - \"Name\": text input, starts \"\".\n * - \"Calculate\": select; options sum \"Total\", average \"Average per month\", count \"Number of\n *   transactions\", ratio \"Share\", change \"Change\". Starts \"sum\".\n * - \"Of\": select; in \"Money in\", out \"Money out\", net \"Net\". Starts \"out\".\n * - \"As a share of\": select, only when Calculate is \"ratio\"; in \"All money in\", out \"All money out\".\n *   Starts \"in\".\n * - \"Group by\": select offering only allowedGroupings(operation, of); none \"Nothing\", month \"Month\",\n *   category \"Category\", merchant \"Merchant\". Starts \"none\". When a change of Calculate or Of makes\n *   the chosen grouping not allowed, the state goes back to \"none\" (it stays \"none\" if they are\n *   changed back).\n * - \"Category\": select; value \"\" \"All\", then CATEGORIES except transfer, card_payment and\n *   loan_payment, then `categories` (the user's own), each with categoryLabel as text. Starts \"\".\n * - \"Merchant\": select; value \"\" \"All\", then the distinct non-null cleanMerchant(tx.merchant) of\n *   `transactions`, sorted with plain sort(), without \"__proto__\". Starts \"\".\n * - \"Months\": <input type=\"text\" inputMode=\"numeric\">, starts \"3\".\n * - \"Only full months\": checkbox, starts checked.\n * - <button type=\"submit\">Add metric</button>\n * Submit (preventDefault). While `saving` do nothing at all (the button has aria-disabled=\"true\",\n * never disabled). name = typed name trimmed; it is bad if empty, longer than 60, or\n * cleanBankText(name) !== name. Months (trimmed) is bad unless it is digits only and from 1 to 36.\n * Each bad field shows <p role=\"alert\" id={...}> with BAD_NAME or BAD_MONTHS (ids from useId), and\n * its input gets aria-invalid=\"true\" and aria-describedby that id; then nothing is sent. Errors are\n * recomputed on each submit. When valid:\n *   onChange(\"/api/metrics/add\", { name, operation, of, ratioTo, groupBy, months: <number>,\n *     fullMonths, category, merchant })\n * with ratioTo only for \"ratio\", and category and merchant only when not \"\" (leave the keys out).\n * The form keeps its values after submit, server errors and live updates. It resets to the starting\n * values once `metrics` gains a saved metric whose spec.name is the submitted name: at submit,\n * remember the name only if no metric had it then; a useEffect on [metrics] resets and forgets it\n * when one appears.\n */\nfunction MetricForm({ metrics, categories, transactions, saving, onChange }: FormProps): ReactElement {\n  const [name, setName] = useState(\"\");\n  const [operation, setOperation] = useState<\"sum\" | \"average\" | \"count\" | \"ratio\" | \"change\">(\"sum\");\n  const [of, setOf] = useState<\"in\" | \"out\" | \"net\">(\"out\");\n  const [ratioTo, setRatioTo] = useState<\"in\" | \"out\">(\"in\");\n  const [groupBy, setGroupBy] = useState<\"none\" | \"month\" | \"category\" | \"merchant\">(\"none\");\n  const [category, setCategory] = useState(\"\");\n  const [merchant, setMerchant] = useState(\"\");\n  const [months, setMonths] = useState(\"3\");\n  const [fullMonths, setFullMonths] = useState(true);\n  const [submittedName, setSubmittedName] = useState<string | null>(null);\n\n  const nameId = useId();\n  const monthsId = useId();\n\n  // When Calculate or Of changes, reset groupBy if the current value is no longer allowed\n  const allowed = allowedGroupings(operation, of);\n  if (!allowed.includes(groupBy)) {\n    setGroupBy(\"none\");\n  }\n\n  // Compute distinct merchants once\n  const merchants = Array.from(\n    new Set(\n      transactions\n        .map((t) => cleanMerchant(t.merchant))\n        .filter((m): m is string => m != null)\n    )\n  ).sort();
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 2 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me fix that.

### Tool write_function

```
{"marker":"metric-form","code":"/**\n * A closed <details><summary>Add a metric</summary> holding\n * <form className=\"plan-form\" noValidate>. Each control is inside its own <label> whose text is the\n * accessible name. In order:\n * - \"Name\": text input, starts \"\".\n * - \"Calculate\": select; options sum \"Total\", average \"Average per month\", count \"Number of\n *   transactions\", ratio \"Share\", change \"Change\". Starts \"sum\".\n * - \"Of\": select; in \"Money in\", out \"Money out\", net \"Net\". Starts \"out\".\n * - \"As a share of\": select, only when Calculate is \"ratio\"; in \"All money in\", out \"All money out\".\n *   Starts \"in\".\n * - \"Group by\": select offering only allowedGroupings(operation, of); none \"Nothing\", month \"Month\",\n *   category \"Category\", merchant \"Merchant\". Starts \"none\". When a change of Calculate or Of makes\n *   the chosen grouping not allowed, the state goes back to \"none\" (it stays \"none\" if they are\n *   changed back).\n * - \"Category\": select; value \"\" \"All\", then CATEGORIES except transfer, card_payment and\n *   loan_payment, then `categories` (the user's own), each with categoryLabel as text. Starts \"\".\n * - \"Merchant\": select; value \"\" \"All\", then the distinct non-null cleanMerchant(tx.merchant) of\n *   `transactions`, sorted with plain sort(), without \"__proto__\". Starts \"\".\n * - \"Months\": <input type=\"text\" inputMode=\"numeric\">, starts \"3\".\n * - \"Only full months\": checkbox, starts checked.\n * - <button type=\"submit\">Add metric</button>\n * Submit (preventDefault). While `saving` do nothing at all (the button has aria-disabled=\"true\",\n * never disabled). name = typed name trimmed; it is bad if empty, longer than 60, or\n * cleanBankText(name) !== name. Months (trimmed) is bad unless it is digits only and from 1 to 36.\n * Each bad field shows <p role=\"alert\" id={...}> with BAD_NAME or BAD_MONTHS (ids from useId), and\n * its input gets aria-invalid=\"true\" and aria-describedby that id; then nothing is sent. Errors are\n * recomputed on each submit. When valid:\n *   onChange(\"/api/metrics/add\", { name, operation, of, ratioTo, groupBy, months: <number>,\n *     fullMonths, category, merchant })\n * with ratioTo only for \"ratio\", and category and merchant only when not \"\" (leave the keys out).\n * The form keeps its values after submit, server errors and live updates. It resets to the starting\n * values once `metrics` gains a saved metric whose spec.name is the submitted name: at submit,\n * remember the name only if no metric had it then; a useEffect on [metrics] resets and forgets it\n * when one appears.\n */\nfunction MetricForm({ metrics, categories, transactions, saving, onChange }: FormProps): ReactElement {\n  const [name, setName] = useState(\"\");\n  const [operation, setOperation] = useState<\"sum\" | \"average\" | \"count\" | \"ratio\" | \"change\">(\"sum\");\n  const [of, setOf] = useState<\"in\" | \"out\" | \"net\">(\"out\");\n  const [ratioTo, setRatioTo] = useState<\"in\" | \"out\">(\"in\");\n  const [groupBy, setGroupBy] = useState<\"none\" | \"month\" | \"category\" | \"merchant\">(\"none\");\n  const [category, setCategory] = useState(\"\");\n  const [merchant, setMerchant] = useState(\"\");\n  const [months, setMonths] = useState(\"3\");\n  const [fullMonths, setFullMonths] = useState(true);\n  const [submittedName, setSubmittedName] = useState<string | null>(null);\n\n  const nameId = useId();\n  const monthsId = useId();\n\n  // When Calculate or Of changes, reset groupBy if the current value is no longer allowed\n  const allowed = allowedGroupings(operation, of);\n  if (!allowed.includes(groupBy)) {\n    setGroupBy(\"none\");\n  }\n\n  // Compute distinct merchants once\n  const merchants = Array.from(\n    new Set(\n      transactions\n        .map((t) => cleanMerchant(t.merchant))\n        .filter((m): m is string => m != null)\n    )\n  ).sort();\n\n  // Compute allowed built
```

→

```
OK: wrote 272 lines between the metric-form markers; all functions written
```

## Stopped: every marker written
