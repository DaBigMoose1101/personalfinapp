// The bank routes' work, apart from HTTP.
import { chatEmptyInput } from "@finapp/shared/agent-inputs";
import { BankError, type Banks } from "./banks.ts";

export type BankReply = { status: 200 | 400 | 404 | 409 | 502; body: string };

/** The bank routes and the one method each accepts (GET includes HEAD). */
export const BANK_ROUTES: ReadonlyMap<string, "GET" | "POST"> = new Map([
  ["/api/banks", "GET"],
  ["/api/banks/connect", "POST"],
  ["/api/banks/cancel", "POST"],
  ["/api/banks/sync", "POST"],
]);

// FACTORY:BEGIN apply-bank-request
/**
 * Answers one bank route whose method and token have been checked. A 200 body is JSON.stringify of
 * the BankState.
 * - "/api/banks": banks.state() (`text` is ignored).
 * - a POST path: JSON.parse(text) fails, or chatEmptyInput.safeParse (it accepts only {}) fails:
 *   400 "Invalid input" (never echo any of the input). Then "/api/banks/connect": await
 *   banks.connect(); "/api/banks/cancel": banks.cancel(); "/api/banks/sync":
 *   banks.sync({ refresh: true }).
 * - a BankError thrown or rejected: its status, and its message as the body.
 * - any other path: 404 "Not found". Other errors are not caught.
 */
export async function applyBankRequest(banks: Banks, path: string, text: string): Promise<BankReply> {
  throw new Error("not implemented");
}
// FACTORY:END apply-bank-request
