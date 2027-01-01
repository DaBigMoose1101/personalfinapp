target: packages/web/src/ChartsSection.tsx
markers: charts-section

## Functions
```ts
// FACTORY:BEGIN charts-section
/**
 * <section aria-labelledby="charts-heading">
 *   <h2 id="charts-heading" tabIndex={-1}>Charts</h2>
 * then, under the heading:
 * - while the add form is open: <ChartForm start={NEW_CHART} (no chartId) charts accounts
 *   transactions categories saving onChange onClose />;
 * - else, with charts.length >= MAX_CHARTS:
 *   <p className="note">You have 20 charts, the most allowed. Remove one to add another.</p>
 *   (one string, with MAX_CHARTS for the 20);
 * - else <button type="button">Add a chart</button>, which opens the form.
 * Then, with no charts, <p className="note">No charts yet. Add one, or ask your agent, such as
 * "chart my dining spending by month".</p> (straight double quotes, one string), else one
 * <ChartFigure key={chart.id}> per chart, in order, with all the props and onRemoved, which
 * focuses the heading.
 * Closing the add form (onClose) returns focus to "Add a chart"; if that button is not there (the
 * limit was reached), to the heading. Use refs and a useEffect; no focus on first render. An open
 * add form stays open when the limit is reached by a live update.
 */
export function ChartsSection({ charts, accounts, transactions, categories, saving, onChange }: Props): ReactElement {
  const [addFormOpen, setAddFormOpen] = useState(false);
  const addRef = useRef<HTMLButtonElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const returningRef = useRef(false);

  useEffect(() => {
    if (returningRef.current) {
      if (charts.length < MAX_CHARTS && addRef.current) {
        addRef.current.focus();
      } else if (headingRef.current) {
        headingRef.current.focus();
      }
      returningRef.current = false;
    }
  });

  const handleAdd = () => {
    setAddFormOpen(true);
  };

  const handleCloseAdd = () => {
    returningRef.current = true;
    setAddFormOpen(false);
  };

  const handleRemoved = () => {
    if (headingRef.current) {
      headingRef.current.focus();
    }
  };

  return (
    <section aria-labelledby="charts-heading">
      <h2 id="charts-heading" tabIndex={-1} ref={headingRef}>
        Charts
      </h2>
      {addFormOpen ? (
        <ChartForm
          start={NEW_CHART}
          charts={charts}
          accounts={accounts}
          transactions={transactions}
          categories={categories}
          saving={saving}
          onChange={onChange}
          onClose={handleCloseAdd}
        />
      ) : charts.length >= MAX_CHARTS ? (
        <p className="note">You have {MAX_CHARTS} charts, the most allowed. Remove one to add another.</p>
      ) : (
        <button
          type="button"
          ref={addRef}
          onClick={handleAdd}
        >
          Add a chart
        </button>
      )}
      {charts.length === 0 ? (
        <p className="note">No charts yet. Add one, or ask your agent, such as "chart my dining spending by month".</p>
      ) : (
        charts.map((c) => (
          <ChartFigure
            key={c.id}
            chart={c}
            charts={charts}
            accounts={accounts}
            transactions={transactions}
            categories={categories}
            saving={saving}
            onChange={onChange}
            onRemoved={handleRemoved}
          />
        ))
      )}
    </section>
  );
}
// FACTORY:END charts-section
```

## Failing output
Failing: 'closes the add form when the chart arrives': the <h2> is focused instead of the 'Add a chart' button.

## Diagnosis and fixes
1. The focus effect has no dependency array. ChartForm calls onClose from its own effect, and this parent effect then runs in the same commit, while the form is still open and addRef is null, so it focuses the heading and clears the flag. Give the effect the deps [addFormOpen] and do nothing while addFormOpen is true: `if (!addFormOpen && returningRef.current) {...}`. Inside it, focus addRef.current if it exists, else the heading (the button is not rendered at the limit, so no length check is needed).

## Context
ChartForm's effect on [charts] calls onClose (packages/web/src/ChartForm.tsx).

## Tests
packages/web/src/chart-editor.test.tsx: describe("charts-section").

## Constraints
Change only what the fixes need. No new imports, no new module-level functions, no inline styles. No `any`. Keep thinking short.
