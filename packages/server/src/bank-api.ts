// The bank routes' work, apart from HTTP.
import { chatEmptyInput, signInInput } from "@finapp/shared/agent-inputs";
import { cleanBankText } from "@finapp/shared/bank-text";
import { BankError, type Banks } from "./banks.ts";
import { enqueue } from "./queue.ts";

export const SAMPLE_BANKS_MESSAGE = "Bank connections aren't available: the app is showing the sample data.";
export const SIGN_IN_CANCELLED_MESSAGE = "The sign-in was cancelled.";

/** What the agent's GET replies. Never holds a link or a token. */
export type BankConnections = {
  available: boolean;
  status: "idle" | "connecting" | "syncing";
  setup: string | null;
  banks: { id: string; needsSignIn: boolean; lastSyncedAt: string | null; problem: string | null; untrusted: { name: string } }[];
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
export const AGENT_SIGN_IN_PATH = "/api/agent/bank-sign-in";
/** The agent's bank routes and the one method each accepts (GET includes HEAD). */
export const AGENT_BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  [AGENT_CONNECTIONS_PATH, "GET"],
  [AGENT_SIGN_IN_PATH, "POST"],
]);

// FACTORY:BEGIN apply-bank-request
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
  throw new Error("not implemented");
}
// FACTORY:END apply-bank-request

// FACTORY:BEGIN bank-connections-report
/**
 * What the agent may know about the banks. `banks` is undefined in sample mode: return
 * { available: false, status: "idle", setup: null, banks: [] }. Else from banks.state() only (no
 * other call, no Plaid request): { available: true, status, setup, banks: one per state bank, in
 * order: { id, needsSignIn, lastSyncedAt: syncedAt, problem: error, untrusted: { name:
 * cleanBankText(name) } } }. Exactly these keys: never linkUrl, signInBankId or any other field.
 */
export function bankConnectionsReport(banks: Banks | undefined): BankConnections {
  throw new Error("not implemented");
}
// FACTORY:END bank-connections-report

// FACTORY:BEGIN apply-agent-sign-in
/**
 * Answers the agent's POST for a sign-in link, its method and token already checked. In order:
 * - JSON.parse(text) fails or signInInput.safeParse fails: { status: 400, body: "Invalid input" }
 *   (never echo any of the input).
 * - banks undefined: 400 SAMPLE_BANKS_MESSAGE.
 * - state = await banks.signIn(bankId). A BankError of any status: 400 with its message (the
 *   agent's client only passes on 400 and 500 texts). Other errors are not caught.
 * - state.linkUrl is null or state.signInBankId !== bankId: 400 SIGN_IN_CANCELLED_MESSAGE.
 * - Else await enqueue(async () => {}) (raises the revision, so an open dashboard notices) and
 *   return 200 with JSON.stringify({ link: state.linkUrl, untrusted: { name } }), where name is
 *   cleanBankText of that bank's name in state.banks.
 * The revision is not raised for any refusal.
 */
export async function applyAgentSignIn(banks: Banks | undefined, text: string): Promise<BankReply> {
  throw new Error("not implemented");
}
// FACTORY:END apply-agent-sign-in
