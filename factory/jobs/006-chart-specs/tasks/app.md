target: packages/web/src/App.tsx
markers: dashboard, app

## Functions

### dashboard

```ts
/**
 * The loaded data.
 * No accounts and no transactions:
 *   <section className="empty-state"> with <h2>No accounts yet</h2> and
 *   <p>Run npm run sample-data in the project folder, then reload this page.</p>
 * Otherwise a fragment:
 *   <p className="note">Showing sample data. These accounts and transactions are made up.</p>,
 *   <AccountsSection accounts>, <CashFlowSection cashFlow>,
 *   <SpendingSection spending>,
 *   <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,
 *   <CategoriesSection categories={overview.categories} saving onChange>,
 *   <TransactionsSection transactions accounts categories={overview.categories} saving onChange>,
 *   in that order.
 * <ChartsSection charts={overview.charts} saving={saving} onChange={onChange}> goes right after
 * <SpendingSection>.
 */
function Dashboard({
  overview,
  saving,
  onChange,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
}): ReactElement {
  throw new Error("not implemented");
}
```

### app

```ts
/**
 * The page: a fragment of <header> (with the only <h1>, showing APP_NAME) and <main>.
 * With a token, calls loadOverview(token, signal) in an effect, and aborts that request (with
 * an AbortController) on unmount; a result that arrives after the abort is ignored. With a null
 * token no request is ever made. <main> shows, by state:
 * - token null, or "locked": <section className="empty-state"> with
 *   <h2>Open the link from your terminal</h2> and
 *   <p>Run npm start, then open the full address it prints.</p>
 * - "loading" (also the first render with a token):
 *   <p className="empty-state" role="status">Loading your finances...</p>
 * - "error": <div className="empty-state" role="alert"> with
 *   <p>Couldn't load your finances</p>, <p>{message}</p> and
 *   <button type="button">Try again</button>. The button shows "loading" again and repeats the
 *   request (for example by counting attempts in state that the effect depends on).
 * - "loaded": <Dashboard overview saving onChange={change}>, followed by <SaveStatus save>.
 * `save` and `change` come from useChanges(token, onOverview, onLocked): onOverview sets the state
 * to { status: "loaded", overview } (the Dashboard stays mounted, so search text, "Show more" and
 * the chosen month are kept) and onLocked sets { status: "locked" }. `saving` is
 * save.status === "saving".
 * Live updates: useLiveUpdates(token, the shown overview's revision when loaded else null,
 * onOverview, onLocked), with the same two callbacks as useChanges. onOverview must ignore an
 * overview whose `revision` is lower than the one shown, so a slow refresh can't undo a save: use
 * the functional form, setState((shown) => shown.status === "loaded" && overview.revision <
 * shown.overview.revision ? shown : { status: "loaded", overview }). Call the hooks
 * unconditionally.
 */
export function App({ token }: { token: string | null }): ReactElement {
  throw new Error("not implemented");
}
```

## Current code to keep

The bodies these functions had before this change. Keep what they do, and add only what the doc comment newly asks for.

```ts
function Dashboard({
  overview,
  saving,
  onChange,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
}): ReactElement {
  if (overview.accounts.length === 0 && overview.transactions.length === 0) {
    return (
      <section className="empty-state">
        <h2>No accounts yet</h2>
        <p>Run npm run sample-data in the project folder, then reload this page.</p>
      </section>
    );
  }
  return (
    <>
      <p className="note">Showing sample data. These accounts and transactions are made up.</p>
      <AccountsSection accounts={overview.accounts} />
      <CashFlowSection cashFlow={overview.cashFlow} />
      <SpendingSection spending={overview.spending} />
      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />
      <CategoriesSection categories={overview.categories} saving={saving} onChange={onChange} />
      <TransactionsSection transactions={overview.transactions} accounts={overview.accounts} categories={overview.categories} saving={saving} onChange={onChange} />
    </>
  );
}
```

```ts
export function App({ token }: { token: string | null }): ReactElement {
  const [state, setState] = useState<LoadState>(() => (token === null ? { status: "locked" } : { status: "loading" }));
  const [attempt, setAttempt] = useState(0);

  const { save, change } = useChanges(token, (overview) => setState({ status: "loaded", overview }), () => setState({ status: "locked" }));

  useEffect(() => {
    if (token === null) { setState({ status: "locked" }); return; }
    const controller = new AbortController();
    setState({ status: "loading" });
    loadOverview(token, controller.signal).then((result) => {
      if (!controller.signal.aborted) setState(result);
    });
    return () => controller.abort();
  }, [token, attempt]);

  return (
    <>
      <header><h1>{APP_NAME}</h1></header>
      <main>
        {state.status === "locked" || token === null ? (
          <section className="empty-state">
            <h2>Open the link from your terminal</h2>
            <p>Run npm start, then open the full address it prints.</p>
          </section>
        ) : state.status === "loading" ? (
          <p className="empty-state" role="status">Loading your finances...</p>
        ) : state.status === "error" ? (
          <div className="empty-state" role="alert">
            <p>Couldn't load your finances</p>
            <p>{state.message}</p>
            <button type="button" onClick={() => setAttempt((a) => a + 1)}>Try again</button>
          </div>
        ) : (
          <>
            <Dashboard overview={state.overview} saving={save.status === "saving"} onChange={change} />
            <SaveStatus save={save} />
          </>
        )}
      </main>
    </>
  );
}
```

## Context

`ChartsSection` takes { charts: overview.charts, saving, onChange }. `useLiveUpdates(token: string | null, revision: number | null, onOverview: (overview: Overview) => void, onLocked: () => void): void` (live.ts). Both are imported. `Overview` now has `revision: number`.

## Tests

packages/web/src/live.test.tsx, App.test.tsx and changes.test.tsx.

## Constraints

- Use only what is already imported in the target file and the functions listed here. No new imports, functions at module level, or constants. Local arrow callbacks are fine.
- Strict TypeScript with noUncheckedIndexedAccess. No `any`, no casts to hide errors.

