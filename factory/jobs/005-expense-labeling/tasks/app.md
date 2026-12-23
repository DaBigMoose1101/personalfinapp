target: packages/web/src/App.tsx
markers: dashboard, app

## Functions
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
 *   <TransactionsSection transactions accounts saving onChange>, in that order.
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
// 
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
 */
export function App({ token }: { token: string | null }): ReactElement {
  throw new Error("not implemented");
}
// ```

## Context
useChanges(token, onOverview, onLocked): { save, change }: packages/web/src/changes.ts. SaveStatus({ save }), SpendingSection({ spending }), RulesSection({ proposals, rules, saving, onChange }), TransactionsSection({ transactions, accounts, saving, onChange }): their files in packages/web/src. Call useChanges unconditionally at the top of App. The previous bodies:
```tsx
function Dashboard({ overview }: { overview: Overview }): ReactElement {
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
      <TransactionsSection transactions={overview.transactions} accounts={overview.accounts} />
    </>
  );
}
export function App({ token }: { token: string | null }): ReactElement {
  const [state, setState] = useState<LoadState>(() => {
    if (token === null) {
      return { status: "locked" };
    }
    return { status: "loading" };
  });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (token === null) {
      setState({ status: "locked" });
      return;
    }

    const controller = new AbortController();
    setState({ status: "loading" });

    loadOverview(token, controller.signal).then((result) => {
      if (!controller.signal.aborted) {
        setState(result);
      }
    });

    return () => {
      controller.abort();
    };
  }, [token, attempt]);

  const handleTryAgain = () => {
    setAttempt((a) => a + 1);
  };

  return (
    <>
      <header>
        <h1>{APP_NAME}</h1>
      </header>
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
            <button type="button" onClick={handleTryAgain}>Try again</button>
          </div>
        ) : (
          <Dashboard overview={state.overview} />
        )}
      </main>
    </>
  );
}
```

## Tests
packages/web/src/App.test.tsx, packages/web/src/changes.test.tsx

## Constraints
Use only the imports already in the file; add none and add no new top-level functions (local arrow functions inside a body are fine). Keep each signature exactly. No dangerouslySetInnerHTML, no inline styles.

