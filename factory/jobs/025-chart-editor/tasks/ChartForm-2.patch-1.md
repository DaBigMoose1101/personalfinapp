target: packages/web/src/ChartForm.tsx
markers: chart-form

## Functions
```ts
// FACTORY:BEGIN chart-form
/**
 * A fragment of <form className="plan-form" noValidate aria-label={name}> and then
 * <ChartPreview draft accounts transactions />. name is "New chart" when chartId is undefined,
 * else `Edit chart ${the saved title}`: start.title as it was when the form opened.
 * State: the draft, starting as `start` (keep the first `start` too, in state; later `start`
 * props and live updates never change what is typed), and the problems, starting {}.
 * merchants = merchantOptions(transactions). The form holds <ChartFields> (id from useId();
 * titleRef) and then <button type="submit">Add chart</button> (editing: "Save chart") and
 * <button type="button">Cancel</button>, which calls onClose() and sends nothing. A change from
 * ChartFields sets the draft and clears the problems. The title input is focused once, when the
 * form opens.
 * While `saving`: the submit button has aria-disabled="true" (never disabled) and submitting (by
 * button or Enter) does nothing.
 * On submit (preventDefault), in this order:
 * 1. when saving: nothing;
 * 2. when editing and readDraft(draft).spec is sameChartSpec as readDraft(first start).spec:
 *    onClose(), nothing sent;
 * 3. problems = chartProblems(draft, charts, merchants, chartId === undefined); if it has any
 *    key, show them and send nothing;
 * 4. else clear the problems, remember the spec in a useRef, and call
 *    onChange("/api/charts/save", spec), or onChange("/api/charts/save", { ...spec, chartId })
 *    when editing (never a chartId key when adding).
 * A useEffect on [charts] calls onClose() only when a spec is remembered and `charts` holds it:
 * some chart is sameChartSpec as it (when editing, the chart with id chartId). So the form stays
 * open after a server error and after unrelated live updates.
 */
export function ChartForm({
  start,
  chartId,
  charts,
  accounts,
  transactions,
  categories,
  saving,
  onChange,
  onClose,
}: ChartFormProps): ReactElement {
  const [draft, setDraft] = useState(start);
  const [problems, setProblems] = useState<ChartProblems>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const savedSpec = useRef<ChartSpec | null>(null);

  const name = chartId === undefined ? "New chart" : `Edit chart ${start.title}`;
  const merchants = merchantOptions(transactions);

  // Focus title once on mount
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  // Submit handler
  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();

    // While saving: nothing
    if (saving) return;

    // When editing and spec unchanged: onClose(), nothing sent
    if (chartId !== undefined) {
      const currentSpec = readDraft(draft).spec;
      const originalSpec = readDraft(start).spec;
      if (
        currentSpec &&
        originalSpec &&
        sameChartSpec(currentSpec, originalSpec)
      ) {
        onClose();
        return;
      }
    }

    // Check problems
    const newProblems = chartProblems(
      draft,
      charts,
      merchants,
      chartId === undefined,
    );
    if (Object.keys(newProblems).length > 0) {
      setProblems(newProblems);
      return;
    }

    // Clear problems, remember spec, call onChange
    setProblems({});
    const { spec } = readDraft(draft);
    savedSpec.current = spec;

    if (chartId !== undefined && spec) {
      onChange("/api/charts/save", { ...spec, chartId });
    } else if (spec) {
      onChange("/api/charts/save", spec);
    }
  };

  // useEffect on [charts]: calls onClose() when spec is remembered and charts holds it
  useEffect(() => {
    const spec = savedSpec.current;
    if (!spec) return;

    const found = charts.some((c) => sameChartSpec(c.spec, spec));
    if (found) {
      onClose();
    }
  }, [charts, onClose]);

  return (
    <form
      className="plan-form"
      noValidate
      aria-label={name}
      onSubmit={handleSubmit}
    >
      <ChartFields
        draft={draft}
        problems={problems}
        id={useId()}
        categories={categories}
        merchants={merchants}
        titleRef={titleRef}
        onDraft={(newDraft) => {
          setDraft(newDraft);
          setProblems({});
        }}
      />
      <button type="submit" aria-disabled={saving ? "true" : undefined}>
        {chartId !== undefined ? "Save chart" : "Add chart"}
      </button>
      <button type="button" onClick={onClose}>
        Cancel
      </button>
      <ChartPreview draft={draft} accounts={accounts} transactions={transactions} />
    </form>
  );
}
// FACTORY:END chart-form
```

## Failing output
Failing: 'closes an unchanged edit without sending' (onClose not called after a live update changed the `start` prop), 'waits for the edited chart itself' (closed when a different chart had the submitted spec), 'is named, focuses the title and shows a preview' (preview is inside the form).

## Diagnosis and fixes
1. Keep the first `start` in state: `const [first] = useState(start)`. Use `first` for the draft's initial value, the form name and the unchanged comparison. Never read `start` after that.
2. The charts effect must, when editing, only accept the chart with id chartId: `charts.some((c) => (chartId === undefined || c.id === chartId) && sameChartSpec(c.spec, spec))`. Its deps are [charts] only.
3. Return a fragment: <form>...</form> followed by <ChartPreview .../> AFTER the form, not inside it.
4. Call useId() at the top of the component, not inline in JSX.

## Context
ChartFormProps is above in the file.

## Tests
packages/web/src/chart-editor.test.tsx: describe("chart-form").

## Constraints
Change only what the fixes need. No new imports, no new module-level functions, no inline styles. No `any`. Keep thinking short.
