target: packages/server/src/server.ts
markers: respond-to-email, respond-to-agent-email

## Functions

```ts
// FACTORY:BEGIN respond-to-email
/**
 * Answers a request to one of EMAIL_ROUTES that has passed the Host and Origin checks, exactly like
 * respondToBanks: the method (405 "Method not allowed" with "Allow: GET, HEAD" or "Allow: POST");
 * `api` undefined: 404; the dashboard token api.token (the agent's is refused): 401 "Unauthorized";
 * api.email undefined: 404 "Not found"; POST only: readBody(req, MAX_BODY_BYTES), null: 413
 * "Request too large"; reply with applyEmailRequest(api.email, path, body)'s status and body
 * (JSON_TYPE for 200, else TEXT_PLAIN); any failure: 500 "Internal error". Every reply has
 * "Cache-Control": "no-store". Never rejects. Logs nothing.
 */
async function respondToEmail(req: IncomingMessage, res: ServerResponse, path: string, api: ApiOptions | undefined): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-email

// FACTORY:BEGIN respond-to-agent-email
/**
 * Answers a request to one of AGENT_EMAIL_ROUTES that has passed the Host and Origin checks,
 * exactly like respondToAgentBanks: a method other than GET or HEAD: 405 with "Allow: GET, HEAD";
 * `api` undefined: 404; the token must be api.agentToken (when api.agentToken is undefined the
 * path is not an agent path: the dashboard token is checked and the answer is then 404); else 401
 * "Unauthorized"; api.email undefined: 404 "Not found"; reply with readAgentEmail(api.email,
 * path, query)'s status and body (JSON_TYPE for 200, else TEXT_PLAIN); any failure: 500
 * "Internal error". Every reply has "Cache-Control": "no-store". Never rejects. Logs nothing.
 */
async function respondToAgentEmail(req: IncomingMessage, res: ServerResponse, path: string, query: string, api: ApiOptions | undefined): Promise<void> {
  throw new Error("not implemented");
}
// FACTORY:END respond-to-agent-email
```

## Context
Copy the pattern of respondToBanks and respondToAgentBanks in packages/server/src/server.ts (read them). respond, readBody, isAllowedToken, MAX_BODY_BYTES, TEXT_PLAIN, JSON_TYPE are in that file. applyEmailRequest and readAgentEmail are imported from email-api.ts and return { status, body }.

## Tests
packages/server/src/email-http.test.ts, describe "the routes".

## Constraints
Use only the file's existing imports. Don't add functions, exports or imports at module level (local arrow functions inside a body are fine). Strict TypeScript with noUncheckedIndexedAccess. No console output. 
