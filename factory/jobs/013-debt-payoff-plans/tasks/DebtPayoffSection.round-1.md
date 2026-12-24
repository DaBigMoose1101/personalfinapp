target: packages/web/src/DebtPayoffSection.tsx
markers: terms-form, extra-form

## Current code
```ts
// FACTORY:BEGIN terms-form
/**
 * <form className="plan-form" noValidate> for one debt, with only the fields the lender did not
 * supply:
 *   if !lenderApr:     <label>{`Yearly rate (%) for ${name}`} <input type="text" inputMode="decimal"></label>
 *   if !lenderMinimum: <label>{`Minimum payment for ${name}`} <input type="text" inputMode="decimal"></label>
 * then the errors, then <button type="submit" aria-label={`Save terms for ${name}`}>Save terms</button>.
 * Field text: keep in state what the user typed, starting as null; the input shows typed ?? the
 * saved value, so a new `debt` from a live update never replaces typed text, and an untouched
 * field follows it. Saved value: rate String(aprPercent), minimum formatCents(minimumCents).slice(1)
 * ("325.00"; 0 gives "0.00"); "" when null.
 * Submit (preventDefault). While `saving` do nothing at all. For each field shown, with its
 * trimmed text: "" is allowed; else the rate must pass parsePercent and the minimum
 * parseDollarsOrZero (not null; 0 is valid). Each invalid field shows its own
 * <p role="alert" id={...}> with BAD_RATE or BAD_AMOUNT (ids from useId, one per field), and its
 * input gets aria-invalid="true" and aria-describedby that id; then send nothing. Errors are
 * recomputed on each submit. When all are valid:
 *   onChange("/api/debts/terms", { accountId, apr, minimumPayment })
 * where each is the trimmed text, or null when empty or when the field is not shown. The typed
 * text stays. While `saving` the button has aria-disabled="true" (never the disabled attribute).
 */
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
// FACTORY:END terms-form
```
```ts
// FACTORY:BEGIN extra-form
/**
 * <form className="plan-form" noValidate>:
 *   <label>Extra payment each month <input type="text" inputMode="decimal"></label>
 *   the error, then <button type="submit">Save extra payment</button>.
 * Field text works as in TermsForm (typed ?? saved; typed starts null); saved value is "" when
 * extraCents is 0, else formatCents(extraCents).slice(1).
 * Submit (preventDefault). While `saving` do nothing. Trimmed text "" is sent as "0"; other text
 * must pass parseDollarsOrZero (not null; 0 is valid), else show <p role="alert" id={useId()}>
 * with BAD_AMOUNT, give the input aria-invalid="true" and aria-describedby that id, and send
 * nothing. Valid: remove the error and
 *   onChange("/api/debts/extra", { extraPayment: <trimmed text, or "0"> })
 * The typed text stays. While `saving` the button has aria-disabled="true" (never disabled).
 */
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
// FACTORY:END extra-form
```

## Output and fixes
New tests fail: submitting sends null / "0" for a field that shows a saved value but was not typed in.
Diagnosis: the inputs display `typed ?? saved`, but handleSubmit reads `typed ?? ""`, so saving erases stored values.
Fixes:
1. TermsForm handleSubmit: validate and send `(typedRate ?? savedRate).trim()` and `(typedMin ?? savedMin).trim()`.
2. ExtraForm handleSubmit: use `(typed ?? saved).trim()`. An empty result still sends "0".
3. Change nothing else.

## Context
- savedRate, savedMin, saved are already computed in each component.

## Tests
packages/web/src/debt-payoff.test.tsx

## Constraints
Allowed imports: only those already at the top of the file. Do not add functions or change signatures.
