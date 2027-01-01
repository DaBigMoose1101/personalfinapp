target: packages/web/src/App.tsx
markers: empty-page, dashboard, app

## Functions
```ts
// FACTORY:BEGIN empty-page
/**
 * What a page shows when there are no accounts and no transactions:
 * <section className="empty-state"> with, in order, <h2>{heading}</h2>, <p>{text}</p> and
 * <p><PageLink to="account" go={go}>{linkText}</PageLink></p>.
 */
function EmptyPage({
  heading,
  text,
  linkText,
  go,
}: {
  heading: string;
  text: string;
  linkText: string;
  go: (page: PageId) => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END empty-page

// FACTORY:BEGIN dashboard
/**
 * The loaded data, as a fragment of, in order (hasData is true when there is at least one account
 * or one transaction):
 * 1. hasData ? <p className="note">{dataNote(overview)}</p> : null  (once, above the pages)
 * 2. <div data-page="home" hidden={page !== "home"}>
 * 3. <div data-page="analysis" hidden={page !== "analysis"}>
 * 4. <div data-page="account" hidden={page !== "account"}>
 * All three divs are always rendered: never mount a page conditionally or key it by `page`, so the
 * chat, form text, search, chosen files and polling are kept. No className or style on the divs.
 *
 * Home, with data: <ReceiptsSection> with the two receipt lists, transactions, accounts, saving and
 * onChange, <AccountsSection accounts>, <SpendingLimitSection result={overview.spendingLimit}>.
 * Home, without data: <EmptyPage heading="No accounts yet" text={emptyStateText(overview.dataSet)}
 * linkText={...} go={go}>, linkText being "Connect a bank on the Account page" when
 * usesPlaid(overview.dataSet), else "Import a statement on the Account page".
 *
 * Analysis, with data, in order:
 *   <ChatSection token onLocked visible={page === "analysis"}>,
 *   <CashFlowSection cashFlow>,
 *   <ForecastSection forecast>,
 *   <DebtPayoffSection payoff={overview.debtPayoff} saving onChange>,
 *   <SpendingSection spending>,
 *   <CostCutsSection costCuts={overview.costCuts}>,
 *   <ChartsSection charts={overview.charts} saving onChange>,
 *   <MetricsSection metrics={overview.metrics} proposals={overview.metricProposals}
 *   categories={overview.categories} transactions={overview.transactions} saving onChange>,
 *   <PlansSection> with the four plan lists, the newest month of cashFlow or null, saving and
 *   onChange,
 *   <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,
 *   <CategoriesSection categories={overview.categories} saving onChange>,
 *   <TransactionsSection transactions accounts categories={overview.categories} saving onChange>,
 *   <ExportSection token exportsDir={overview.exportsDir} onLocked>.
 * Analysis, without data: <EmptyPage heading="Nothing to analyze yet"
 * text="This page fills in once you have an account." linkText="Go to the Account page" go={go}>.
 *
 * Account, with or without data, these three always in these three places, so they keep their
 * state when the first accounts arrive:
 *   usesPlaid(overview.dataSet) ? <BanksSection token onLocked revision={overview.revision} />
 *   : null,
 *   <EmailSection token onLocked revision={overview.revision}>,
 *   <ImportSection token overview saving onChange onLocked>.
 */
function Dashboard({
  overview,
  saving,
  onChange,
  token,
  onLocked,
  page,
  go,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
  token: string;
  onLocked: () => void;
  page: PageId;
  go: (page: PageId) => void;
}): ReactElement {
  throw new Error("not implemented");
}
// FACTORY:END dashboard

// FACTORY:BEGIN app
/**
 * The app: a fragment of <header> and <main>. Calls usePage() for { page, go } (unconditionally).
 * <header> holds the only <h1> (showing APP_NAME) and then <PageNav page={page} go={go} />, in
 * every state: locked, loading, error and loaded.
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
 * - "loaded": <Dashboard overview saving onChange={change} token onLocked page go>, followed by
 *   <SaveStatus save>, which shows on every page.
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
// FACTORY:END app
```

## Context
usesPlaid, emptyStateText and dataNote are above the stubs in the same file; use them unchanged. PageLink, PageNav: packages/web/src/PageNav.tsx; usePage: packages/web/src/page.ts. All section components are already imported.

Dashboard and App before this change. The section props stay the same (except ChatSection gets `visible`), and App's state handling is unchanged apart from usePage and PageNav:
```tsx
function Dashboard({
  overview,
  saving,
  onChange,
  token,
  onLocked,
}: {
  overview: Overview;
  saving: boolean;
  onChange: Change;
  token: string;
  onLocked: () => void;
}): ReactElement {
  const hasData = overview.accounts.length > 0 || overview.transactions.length > 0;

  return (
    <>
      {usesPlaid(overview.dataSet) ? <BanksSection token={token} onLocked={onLocked} revision={overview.revision} /> : null}
      <EmailSection token={token} onLocked={onLocked} revision={overview.revision} />
      {hasData ? (
        <>
          <p className="note">{dataNote(overview)}</p>
          <ChatSection token={token} onLocked={onLocked} />
          <ReceiptsSection
            suggestions={overview.receiptSuggestions}
            choices={overview.receiptChoices}
            transactions={overview.transactions}
            accounts={overview.accounts}
            saving={saving}
            onChange={onChange}
          />
          <AccountsSection accounts={overview.accounts} />
          <SpendingLimitSection result={overview.spendingLimit} />
          <CashFlowSection cashFlow={overview.cashFlow} />
          <ForecastSection forecast={overview.forecast} />
          <DebtPayoffSection payoff={overview.debtPayoff} saving={saving} onChange={onChange} />
          <SpendingSection spending={overview.spending} />
          <CostCutsSection costCuts={overview.costCuts} />
          <ChartsSection charts={overview.charts} saving={saving} onChange={onChange} />
          <MetricsSection
            metrics={overview.metrics}
            proposals={overview.metricProposals}
            categories={overview.categories}
            transactions={overview.transactions}
            saving={saving}
            onChange={onChange}
          />
          <PlansSection
            budgetProposals={overview.budgetProposals}
            goalProposals={overview.goalProposals}
            budgets={overview.budgets}
            goals={overview.goals}
            month={overview.cashFlow[0]?.month ?? null}
            saving={saving}
            onChange={onChange}
          />
          <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving={saving} onChange={onChange} />
          <CategoriesSection categories={overview.categories} saving={saving} onChange={onChange} />
          <TransactionsSection
            transactions={overview.transactions}
            accounts={overview.accounts}
            categories={overview.categories}
            saving={saving}
            onChange={onChange}
          />
          <ExportSection token={token} exportsDir={overview.exportsDir} onLocked={onLocked} />
        </>
      ) : (
        <section className="empty-state">
          <h2>No accounts yet</h2>
          <p>{emptyStateText(overview.dataSet)}</p>
        </section>
      )}
      <ImportSection token={token} overview={overview} saving={saving} onChange={onChange} onLocked={onLocked} />
    </>
  );
}

export function App({ token }: { token: string | null }): ReactElement {
  const [state, setState] = useState<LoadState>(() => (token === null ? { status: "locked" } : { status: "loading" }));
  const [attempt, setAttempt] = useState(0);

  const showOverview = (overview: Overview) => {
    setState((shown) =>
      shown.status === "loaded" && overview.revision < shown.overview.revision
        ? shown
        : { status: "loaded", overview }
    );
  };

  const lock = () => {
    setState({ status: "locked" });
  };

  const { save, change } = useChanges(token, showOverview, lock);

  const revision = state.status === "loaded" ? state.overview.revision : null;

  useLiveUpdates(token, revision, showOverview, lock);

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
            <Dashboard overview={state.overview} saving={save.status === "saving"} onChange={change} token={token} onLocked={lock} />
            <SaveStatus save={save} />
          </>
        )}
      </main>
    </>
  );
}
```

## Tests
packages/web/src/pages-app.test.tsx, packages/web/src/App.test.tsx

## Constraints
Only the imports already at the top of the file. No new exports or module-level declarations. No inline styles. Write each section's JSX in full; leave no placeholder comments.
