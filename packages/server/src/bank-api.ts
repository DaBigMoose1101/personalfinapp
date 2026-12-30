// The bank routes' work, apart from HTTP.
import { chatEmptyInput, signInInput } from "@finapp/shared/agent-inputs";
import { cleanBankText } from "@finapp/shared/bank-text";
import { BankError, type Banks } from "./banks.ts";

/** What the agent's GET replies. Never holds a link or a token. */
export type BankConnections = {
  available: boolean;
  status: "idle" | "connecting" | "syncing";
  setup: string | null;
  banks: { needsSignIn: boolean; lastSyncedAt: string | null; problem: string | null; untrusted: { name: string } }[];
};

export type BankReply = { status: 200 | 400 | 404 | 409 | 502; body: string };

/** The bank routes and the one method each accepts (GET includes HEAD). */
export const BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  ["/api/banks", "GET"],
  ["/api/banks/connect", "POST"],
  ["/api/banks/cancel", "POST"],
  ["/api/banks/sync", "POST"],
  ["/api/banks/sign-in", "POST"],
]);

export const AGENT_CONNECTIONS_PATH = "/api/agent/bank-connections";
/** The agent's bank routes and the one method each accepts (GET includes HEAD). */
export const AGENT_BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  [AGENT_CONNECTIONS_PATH, "GET"],
]);

/**
 * Answers one of BANK_ROUTES whose method and token have been checked. A 200 body is
 * JSON.stringify of the BankState.
 * - "/api/banks": banks.state() (`text` is ignored).
 * - "/api/banks/connect", "/cancel", "/sync": JSON.parse(text) fails, or chatEmptyInput.safeParse
 *   (it accepts only {}) fails: 400 "Invalid input" (never echo any of the input). Then connect:
 *   await banks.connect(); cancel: banks.cancel(); sync: banks.sync({ refresh: true }).
 * - "/api/banks/sign-in": the same, but with signInInput ({ bankId }); then
 *   await banks.signIn(bankId).
 * - a BankError thrown or rejected: its status, and its message as the body.
 * - any other path: 404 "Not found". Other errors are not caught.
 */
export async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {
  if (path === "/api/banks") {
    return { status: 200, body: JSON.stringify(banks.state()) };
  }

  if (path === "/api/banks/connect" || path === "/api/banks/cancel" || path === "/api/banks/sync") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { status: 400, body: "Invalid input" };
    }
    const parsedResult = chatEmptyInput.safeParse(parsed);
    if (!parsedResult.success) {
      return { status: 400, body: "Invalid input" };
    }

    try {
      if (path === "/api/banks/connect") {
        return { status: 200, body: JSON.stringify(await banks.connect()) };
      }
      if (path === "/api/banks/cancel") {
        return { status: 200, body: JSON.stringify(banks.cancel()) };
      }
      // path === "/api/banks/sync"
      return { status: 200, body: JSON.stringify(banks.sync({ refresh: true })) };
    } catch (error) {
      if (error instanceof BankError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
  }

  if (path === "/api/banks/sign-in") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { status: 400, body: "Invalid input" };
    }
    const parsedResult = signInInput.safeParse(parsed);
    if (!parsedResult.success) {
      return { status: 400, body: "Invalid input" };
    }

    try {
      return { status: 200, body: JSON.stringify(await banks.signIn(parsedResult.data.bankId)) };
    } catch (error) {
      if (error instanceof BankError) {
        return { status: error.status, body: error.message };
      }
      throw error;
    }
  }

  return { status: 404, body: "Not found" };
}

// FACTORY:BEGIN bank-connections-report
/**
 * What the agent may know about the banks: how fresh the stored data is. `banks` is undefined in
 * sample mode: return { available: false, status: "idle", setup: null, banks: [] }. Else from
 * banks.state() only (no other call, no Plaid request): { available: true, status, setup, banks:
 * one per state bank, in order: { needsSignIn, lastSyncedAt: syncedAt, problem: error,
 * untrusted: { name: cleanBankText(name) } } }. Exactly these keys: never a bank id, linkUrl,
 * signInBankId, slots or any other field.
 */
export function bankConnectionsReport(banks: Banks | undefined): BankConnections {
  if (banks === undefined) {
    return { available: false, status: "idle", setup: null, banks: [] };
  }

  const state = banks.state();
  return {
    available: true,
    status: state.status,
    setup: state.setup,
    banks: state.banks.map((b) => ({
      needsSignIn: b.needsSignIn,
      lastSyncedAt: b.syncedAt,
      problem: b.error,
      untrusted: { name: cleanBankText(b.name) },
    })),
  };
}
// FACTORY:END bank-connections-report
