# patch DebtPayoffSection.patch-1

target: packages/web/src/DebtPayoffSection.tsx
markers: terms-form, extra-form

## Turn 1 (tool_calls)

### Thinking

Let me understand the problem:

1. The current code calls `useId()` inside `handleSubmit`, which is a hook call inside a nested function. This is invalid in React - hooks can only be called at the top level of a component.

2. The fix instructions say:
   - Call `useId()` at the top of each component (unconditionally)
   - Keep boolean state for each error
   - On submit, set the error booleans based on validation
   - Use the error boolean to control aria-invalid and aria-describedby
   - Show the error <p> only when the error is true

Let me fix both functions:

For `TermsForm`:
- Need two `useId()` calls at the top level
- Need boolean state for rateError and minError
- On submit, validate and set the booleans
- Use the booleans for aria-invalid/aria-describedby
- Show error <p> only when boolean is true

For `ExtraForm`:
- Need one `useId()` call at the top level
- Need boolean state for error
- On submit, validate and set the boolean
- Use the boolean for aria-invalid/aria-describedby
- Show error <p> only when boolean is true

Let me write the corrected code:

```tsx
function TermsForm({ debt, saving, onChange }: Saving & { debt: Debt }): ReactElement {
  const { accountId, name, lenderApr, lenderMinimum, aprPercent, minimumCents } = debt;
  const [typedRate, setTypedRate] = useState<string | null>(null);
  const [typedMin, setTypedMin] = useState<string | null>(null);
  const [rateError, setRateError] = useState(false);
  const [minError, setMinError] = useState(false);

  const rateErrorId = useId();
  const minErrorId = useId();

  const showRate = !lenderApr;
  const showMin = !lenderMinimum;

  const savedRate = aprPercent !== null ? String(aprPercent) : "";
  const savedMin = minimumCents !== null ? formatCents(minimumCents).slice(1) : "";

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    let hasError = false;
    let apr: string | null = null;
    let minimumPayment: string | null = null;

    if (showRate) {
      const trimmed = (typedRate ?? "").trim();
      if (trimmed !== "") {
        if (parsePercent(trimmed) === null) {
          hasError = true;
          setRateError(true);
        } else {
          apr = trimmed;
          setRateError(false);
        }
      } else {
        setRateError(false);
      }
    }

    if (showMin) {
      const trimmed = (typedMin ?? "").trim();
      if (trimmed !== "") {
        if (parseDollarsOrZero(trimmed) === null) {
          hasError = true;
          setMinError(true);
        } else {
          minimumPayment = trimmed;
          setMinError(false);
        }
      } else {
        setMinError(false);
      }
    }

    if (hasError) return;

    onChange("/api/debts/terms", { accountId, apr, minimumPayment });
  };

  return (
    <form className="plan-form" noValidate onSubmit={handleSubmit}>
      {showRate && (
        <label>
          {`Yearly rate (%) for ${name}`}{" "}
          <input
            type="text"
            inputMode="decimal"
            value={typedRate ?? savedRate}
            onChange={(e) => setTypedRate(e.target.value)}
            aria-invalid={rateError ? "true" : undefined}
            aria-describedby={rateError ? rateErrorId : undefined}
          />
        </label>
      )}
      {showMin && (
        <label>
          {`Minimum payment for ${name}`}{" "}
          <input
            type="text"
            inputMode="decimal"
            value={typedMin ?? savedMin}
            onChange={(e) => setTypedMin(e.target.value)}
            aria-invalid={minError ? "true" : undefined}
            aria-describedby={minError ? minErrorId : undefined}
          />
        </label>
      )}
      {rateError && <p role="alert" id={rateErrorId}>{BAD_RATE}</p>}
      {minError && <p role="alert" id={minErrorId}>{BAD_AMOUNT}</p>}
      <button type="submit" aria-label={`Save terms for ${name}`} aria-disabled={saving ? "true" : undefined}>
        Save terms
      </button>
    </form>
  );
}
```

For `ExtraForm`:

```tsx
function ExtraForm({ extraCents, saving, onChange }: Saving & { extraCents: number }): ReactElement {
  const [typed, setTyped] = useState<string | null>(null);
  const [error, setError] = useState(false);

  const errorId = useId();

  const saved = extraCents === 0 ? "" : formatCents(extraCents).slice(1);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const trimmed = (typed ?? "").trim();
    if (trimmed === "") {
      setError(false);
      onChange("/api/debts/extra", { extraPayment: "0" });
      return;
    }

    if (parseDollarsOrZero(trimmed) === null) {
      setError(true);
      return;
    }

    setError(false);
    onChange("/api/debts/extra", { extraPayment: trimmed });
  };

  return (
    <form className="plan-form" noValidate onSubmit={handleSubmit}>
      <label>
        Extra payment each month{" "}
        <input
          type="text"
          inputMode="decimal"
          value={typed ?? saved}
          onChange={(e) => setTyped(e.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </label>
      {error && <p role="alert" id={errorId}>{BAD_AMOUNT}</p>}
      <button type="submit" aria-disabled={saving ? "true" : undefined}>
        Save extra payment
      </button>
    </form>
  );
}
```

Wait, I need to check the types. The `useId()` returns a string, so `rateErrorId` and `minErrorId` will be strings. The `errorId` in ExtraForm will also be a string.

Looking at the original code, the error state was `useState<string | null>(null)` but now we're using boolean state `useState(false)`.

The `aria-describedby` prop expects `string | undefined` or similar, and we're using `error ? id : undefined` which should work.

Let me also check if there are any type issues with the return types. `useId()` returns `string` in React 18+.

Actually, wait - I need to check what React version is being used and what `useId` returns. Let me check the package.json or tsconfig.

Actually, looking at the code more carefully, the original had `useState<string | null>(null)` for errorId, but that was being set to the result of `useId()`. In newer React versions, `useId()` returns a string. So the type should be fine.

Let me also verify the logic for TermsForm. When a field is not shown (lenderApr is true), we shouldn't validate it. The original code handled this correctly by only checking if `showRate` or `showMin` is true.

I think my fixes are correct. Let me write them out.

### Tool write_function

```
{"marker":"terms-form","code":"/**\n * <form className=\"plan-form\" noValidate> for one debt, with only the fields the lender did not\n * supply:\n *   if !lenderApr:     <label>{`Yearly rate (%) for ${name}`} <input type=\"text\" inputMode=\"decimal\"></label>\n *   if !lenderMinimum: <label>{`Minimum payment for ${name}`} <input type=\"text\" inputMode=\"decimal\"></label>\n * then the errors, then <button type=\"submit\" aria-label={`Save terms for ${name}`}>Save terms</button>.\n * Field text: keep in state what the user typed, starting as null; the input shows typed ?? the\n * saved value, so a new `debt` from a live update never replaces typed text, and an untouched\n * field follows it. Saved value: rate String(aprPercent), minimum formatCents(minimumCents).slice(1)\n * (\"325.00\"; 0 gives \"0.00\"); \"\" when null.\n * Submit (preventDefault). While `saving` do nothing at all. For each field shown, with its\n * trimmed text: \"\" is allowed; else the rate must pass parsePercent and the minimum\n * parseDollarsOrZero (not null; 0 is valid). Each invalid field shows its own\n * <p role=\"alert\" id={...}> with BAD_RATE or BAD_AMOUNT (ids from useId, one per field), and its\n * input gets aria-invalid=\"true\" and aria-describedby that id; then send nothing. Errors are\n * recomputed on each submit. When all are valid:\n *   onChange(\"/api/debts/terms\", { accountId, apr, minimumPayment })\n * where each is the trimmed text, or null when empty or when the field is not shown. The typed\n * text stays. While `saving` the button has aria-disabled=\"true\" (never the disabled attribute).\n */\nfunction TermsForm({ debt, saving, onChange }: Saving & { debt: Debt }): ReactElement {\n  const { accountId, name, lenderApr, lenderMinimum, aprPercent, minimumCents } = debt;\n  const [typedRate, setTypedRate] = useState<string | null>(null);\n  const [typedMin, setTypedMin] = useState<string | null>(null);\n  const [rateError, setRateError] = useState(false);\n  const [minError, setMinError] = useState(false);\n\n  const rateErrorId = useId();\n  const minErrorId = useId();\n\n  const showRate = !lenderApr;\n  const showMin = !lenderMinimum;\n\n  const savedRate = aprPercent !== null ? String(aprPercent) : \"\";\n  const savedMin = minimumCents !== null ? formatCents(minimumCents).slice(1) : \"\";\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n\n    let hasError = false;\n    let apr: string | null = null;\n    let minimumPayment: string | null = null;\n\n    if (showRate) {\n      const trimmed = (typedRate ?? \"\").trim();\n      if (trimmed !== \"\") {\n        if (parsePercent(trimmed) === null) {\n          hasError = true;\n          setRateError(true);\n        } else {\n          apr = trimmed;\n          setRateError(false);\n        }\n      } else {\n        setRateError(false);\n      }\n    }\n\n    if (showMin) {\n      const trimmed = (typedMin ?? \"\").trim();\n      if (trimmed !== \"\") {\n        if (parseDollarsOrZero(trimmed) === null) {\n          hasError = true;\n          setMinError(true);\n        } else {\n          minimumPayment = trimmed;\n          setMinError(false);\n        }\n      } else {\n        setMinError(false);\n      }\n    }\n\n    if (hasError) return;\n\n    onChange(\"/api/debts/terms\", { accountId, apr, minimumPayment });\n  };\n\n  return (\n    <form className=\"plan-form\" noValidate onSubmit={handleSubmit}>\n      {showRate && (\n        <label>\n          {`Yearly rate (%) for ${name}`}{\" \"}\n          <input\n            type=\"text\"\n            inputMode=\"decimal\"\n            value={typedRate ?? savedRate}\n            onChange={(e) => setTypedRate(e.target.value)}\n            aria-invalid={rateError ? \"true\" : undefined}\n            aria-describedby={rateError ? rateErrorId : undefined}\n          />\n        </label>\n      )}\n      {showMin && (\n        <label>\n          {`Minimum payment for ${name}`}{\" \"
```

→

```
OK: wrote 115 lines between the terms-form markers; still to write: extra-form
```

### Tool write_function

```
{"marker":"extra-form","code":"/**\n * <form className=\"plan-form\" noValidate>:\n *   <label>Extra payment each month <input type=\"text\" inputMode=\"decimal\"></label>\n *   the error, then <button type=\"submit\">Save extra payment</button>.\n * Field text works as in TermsForm (typed ?? saved; typed starts null); saved value is \"\" when\n * extraCents is 0, else formatCents(extraCents).slice(1).\n * Submit (preventDefault). While `saving` do nothing. Trimmed text \"\" is sent as \"0\"; other text\n * must pass parseDollarsOrZero (not null; 0 is valid), else show <p role=\"alert\" id={useId()}>\n * with BAD_AMOUNT, give the input aria-invalid=\"true\" and aria-describedby that id, and send\n * nothing. Valid: remove the error and\n *   onChange(\"/api/debts/extra\", { extraPayment: <trimmed text, or \"0\"> })\n * The typed text stays. While `saving` the button has aria-disabled=\"true\" (never disabled).\n */\nfunction ExtraForm({ extraCents, saving, onChange }: Saving & { extraCents: number }): ReactElement {\n  const [typed, setTyped] = useState<string | null>(null);\n  const [error, setError] = useState(false);\n\n  const errorId = useId();\n\n  const saved = extraCents === 0 ? \"\" : formatCents(extraCents).slice(1);\n\n  const handleSubmit = (e: FormEvent) => {\n    e.preventDefault();\n    if (saving) return;\n\n    const trimmed = (typed ?? \"\").trim();\n    if (trimmed === \"\") {\n      setError(false);\n      onChange(\"/api/debts/extra\", { extraPayment: \"0\" });\n      return;\n    }\n\n    if (parseDollarsOrZero(trimmed) === null) {\n      setError(true);\n      return;\n    }\n\n    setError(false);\n    onChange(\"/api/debts/extra\", { extraPayment: trimmed });\n  };\n\n  return (\n    <form className=\"plan-form\" noValidate onSubmit={handleSubmit}>\n      <label>\n        Extra payment each month{\" \"}\n        <input\n          type=\"text\"\n          inputMode=\"decimal\"\n          value={typed ?? saved}\n          onChange={(e) => setTyped(e.target.value)}\n          aria-invalid={error ? \"true\" : undefined}\n          aria-describedby={error ? errorId : undefined}\n        />\n      </label>\n      {error && <p role=\"alert\" id={errorId}>{BAD_AMOUNT}</p>}\n      <button type=\"submit\" aria-disabled={saving ? \"true\" : undefined}>\n        Save extra payment\n      </button>\n    </form>\n  );\n}"}
```

→

```
OK: wrote 61 lines between the extra-form markers; all functions written
```

## Stopped: every marker written
