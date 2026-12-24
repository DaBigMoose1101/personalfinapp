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

  return { status: 404, body: "Not found" };
}
// FACTORY:END apply-bank-request
