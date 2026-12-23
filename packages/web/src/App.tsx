import { APP_NAME } from "@finapp/shared";
import type { ReactElement } from "react";

// FACTORY:BEGIN app
/**
 * The empty dashboard. Takes no props and makes no requests. Returns a fragment with:
 * - <header> containing the page's only <h1>, showing APP_NAME;
 * - <main> containing <section className="empty-state"> with an <h2> reading
 *   "No accounts yet" and a <p> reading
 *   "Your accounts, transactions and charts will appear here."
 * No buttons, links or inline styles.
 */
export function App(): ReactElement {
  return (
    <>
      <header>
        <h1>{APP_NAME}</h1>
      </header>
      <main>
        <section className="empty-state">
          <h2>No accounts yet</h2>
          <p>Your accounts, transactions and charts will appear here.</p>
        </section>
      </main>
    </>
  );
}
// FACTORY:END app
