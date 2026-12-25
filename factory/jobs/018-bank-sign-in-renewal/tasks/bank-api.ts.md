target: packages/server/src/bank-api.ts
markers: apply-bank-request, bank-connections-report, apply-agent-sign-in

## Functions
```ts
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
```

## Context
applyBankRequest before this change:
```ts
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
```
`signInInput` (packages/shared/src/agent-inputs.ts) parses to `{ bankId: string }`. `Banks`, `BankError`: packages/server/src/banks.ts. `cleanBankText`: packages/shared/src/bank-text.ts. `enqueue`: packages/server/src/queue.ts. `BankState`: packages/shared/src/banks.ts.

## Tests
packages/server/src/banks-http.test.ts and packages/server/src/banks-agent-http.test.ts.

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.

