import { APP_NAME } from "@finapp/shared";
import type { Overview } from "@finapp/shared/overview";
import { isImportedAccount } from "@finapp/shared/statement";
import { useEffect, useState, type ReactElement } from "react";
import { AccountsSection } from "./AccountsSection.tsx";
import { BanksSection } from "./BanksSection.tsx";
import { CashFlowSection } from "./CashFlowSection.tsx";
import { CategoriesSection } from "./CategoriesSection.tsx";
import { useChanges, type Change } from "./changes.ts";
import { ChartsSection } from "./ChartsSection.tsx";
import { ChatSection } from "./ChatSection.tsx";
import { CostCutsSection } from "./CostCutsSection.tsx";
import { DebtPayoffSection } from "./DebtPayoffSection.tsx";
import { EmailSection } from "./EmailSection.tsx";
import { ExportSection } from "./ExportSection.tsx";
import { ForecastSection } from "./ForecastSection.tsx";
import { ImportSection } from "./ImportSection.tsx";
import { useLiveUpdates } from "./live.ts";
import { MetricsSection } from "./MetricsSection.tsx";
import { loadOverview, type LoadState } from "./load.ts";
import { PlansSection } from "./PlansSection.tsx";
import { ReceiptsSection } from "./ReceiptsSection.tsx";
import { RulesSection } from "./RulesSection.tsx";
import { SaveStatus } from "./SaveStatus.tsx";
import { SpendingLimitSection } from "./SpendingLimitSection.tsx";
import { SpendingSection } from "./SpendingSection.tsx";
import { TransactionsSection } from "./TransactionsSection.tsx";

/** True for the data sets whose banks are connected through Plaid: "sandbox" and "production". */
function usesPlaid(dataSet: Overview["dataSet"]): boolean {
  return dataSet === "sandbox" || dataSet === "production";
}

/**
 * What to do when there are no accounts: for "sample", "Run npm run sample-data in the project
 * folder, then reload this page."; for "sandbox" and "production", "Connect a bank to see its
 * accounts and transactions.".
 */
function emptyStateText(dataSet: Overview["dataSet"]): string {
  if (dataSet === "sandbox" || dataSet === "production") {
    return "Connect a bank to see its accounts and transactions.";
  }
  return "Run npm run sample-data in the project folder, then reload this page.";
}

/**
 * The note above the data.
 * - overview.dataSet "production": "Showing your real accounts and transactions.", with or without
 *   imports.
 * - else, when no account passes isImportedAccount: "Showing sample data. These accounts and
 *   transactions are made up." or, for "sandbox", "Showing Plaid sandbox data. These banks and
 *   transactions are made up.".
 * - with an imported account: "Showing sample data. The accounts and transactions are made up,
 *   except those you imported. Running npm run sample-data deletes your imports." or, in sandbox,
 *   "Showing Plaid sandbox data. These banks and transactions are made up, except those you
 *   imported.".
 * Each is one line, with single spaces.
 */
function dataNote(overview: Overview): string {
  if (overview.dataSet === "production") {
    return "Showing your real accounts and transactions.";
  }

  const hasImported = overview.accounts.some((a) => isImportedAccount(a.id));
  const isSandbox = overview.dataSet === "sandbox";

  if (hasImported) {
    if (isSandbox) {
      return "Showing Plaid sandbox data. These banks and transactions are made up, except those you imported.";
    }
    return "Showing sample data. The accounts and transactions are made up, except those you imported. Running npm run sample-data deletes your imports.";
  }

  if (isSandbox) {
    return "Showing Plaid sandbox data. These banks and transactions are made up.";
  }
  return "Showing sample data. These accounts and transactions are made up.";
}

/**
 * The loaded data, as a fragment with four children, always in these four places so that
 * BanksSection, EmailSection and ImportSection keep their state when the first accounts arrive
 * (the second is <EmailSection token onLocked revision>, for every data set; the last is
 * <ImportSection token overview saving onChange onLocked>):
 * 1. usesPlaid(overview.dataSet) ? <BanksSection token onLocked revision={overview.revision} />
 *    : null
 * 2. the rest:
 *    - no accounts and no transactions: <section className="empty-state"> with
 *      <h2>No accounts yet</h2> and <p>{emptyStateText(overview.dataSet)}</p>.
 *    - otherwise a fragment of, in order:
 *      <p className="note">{dataNote(overview)}</p>,
 *      <ChatSection token onLocked>,
 *      <ReceiptsSection> with the two receipt lists, transactions, accounts, saving and onChange,
 *      <AccountsSection accounts>, <SpendingLimitSection result={overview.spendingLimit}>,
 *      <CashFlowSection cashFlow>,
 *      <ForecastSection forecast>,
 *      <DebtPayoffSection payoff={overview.debtPayoff} saving onChange>,
 *      <SpendingSection spending>,
 *      <CostCutsSection costCuts={overview.costCuts}>,
 *      <ChartsSection charts={overview.charts} saving onChange>,
 *      <MetricsSection metrics={overview.metrics} proposals={overview.metricProposals}
 *      categories={overview.categories} transactions={overview.transactions} saving onChange>,
 *      <PlansSection> with the four plan lists, the newest month of cashFlow or null, saving and
 *      onChange,
 *      <RulesSection proposals={overview.ruleProposals} rules={overview.rules} saving onChange>,
 *      <CategoriesSection categories={overview.categories} saving onChange>,
 *      <TransactionsSection transactions accounts categories={overview.categories} saving onChange>,
 *      <ExportSection token exportsDir={overview.exportsDir} onLocked>.
 */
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
