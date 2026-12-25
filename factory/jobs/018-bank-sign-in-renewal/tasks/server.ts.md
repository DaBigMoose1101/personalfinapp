target: packages/server/src/server.ts
markers: respond-to-agent-banks

## Functions
```ts
// FACTORY:BEGIN respond-to-agent-banks
/**
 * Answers a request to one of AGENT_BANK_ROUTES that has passed the Host and Origin checks. Every
 * reply is sent with respond() and the extra header "Cache-Control": "no-store"; errors are
 * TEXT_PLAIN. In order:
 * - the method: AGENT_CONNECTIONS_PATH accepts GET and HEAD, the other path only POST. Otherwise
 *   405 "Method not allowed" with "Allow: GET, HEAD" or "Allow: POST";
 * - `api` is undefined: 404 "Not found";
 * - req.headers.authorization must pass isAllowedToken with api.agentToken, or with api.token when
 *   agentToken is undefined: else 401 "Unauthorized" (so the dashboard's token is refused);
 * - api.agentToken is undefined: 404 "Not found";
 * - AGENT_CONNECTIONS_PATH: `query` (the text after "?", or "") is not "": 400 "Invalid input";
 *   else 200, JSON_TYPE, JSON.stringify(bankConnectionsReport(api.banks)). api.banks may be
 *   undefined (sample mode) and that is not an error;
 * - the POST: only now readBody(req, MAX_BODY_BYTES); null: 413 "Request too large"; then
 *   applyAgentSignIn(api.banks, body): reply with its status and body, JSON_TYPE for 200,
 *   TEXT_PLAIN otherwise;
 * - any failure: 500 "Internal error".
 * Never rejects. Logs nothing.
 */
async function respondToAgentBanks(
  req: IncomingMessage,
  res: ServerResponse,
  path: string,
  query: string,
  api: ApiOptions | undefined,
): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-agent-banks
```

## Context
In the same file, `respondToBanks` and `respondToChange` are the model; helpers `respond`, `readBody`, `isAllowedToken`, `MAX_BODY_BYTES`, `TEXT_PLAIN`, `JSON_TYPE`. From ./bank-api.ts (already imported): `AGENT_BANK_ROUTES`, `AGENT_CONNECTIONS_PATH`, `bankConnectionsReport(banks | undefined)` (returns an object), `applyAgentSignIn(banks | undefined, text): Promise<{ status, body }>`.

## Tests
packages/server/src/banks-agent-http.test.ts.

## Constraints
- Implement only the marked functions. Add no new functions, imports or exports beyond what the file has.
- Follow each doc comment exactly; message strings are the file's constants.

