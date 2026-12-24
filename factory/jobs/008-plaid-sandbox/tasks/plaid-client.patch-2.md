target: packages/server/src/plaid-client.ts
markers: link-result

## Current code

```ts
// FACTORY:BEGIN link-result
/**
 * POST "/link/token/get" (schema linkGetReply) with { link_token: linkToken }. Looks through
 * link_sessions (missing or null means none) in order for the first
 * results.item_add_results[] entry: { status: "done", publicToken: public_token,
 * institutionId: institution.institution_id or null if missing or empty,
 * institution: institution.name, or "Bank" if missing, null or blank after trim }.
 * With no such entry: { status: "ended" } if any session has a non-empty finished_at, else
 * { status: "waiting" }.
 */
export async function linkResult(post: PlaidPost, linkToken: string, signal: AbortSignal): Promise<LinkResult> {
  const result = await post("/link/token/get", { link_token: linkToken }, linkGetReply, signal);
  const sessions = result.link_sessions;
  if (!sessions || sessions.length === 0) {
    return { status: "waiting" };
  }

  for (const session of sessions) {
    const itemAddResults = session.results?.item_add_results;
    if (itemAddResults && itemAddResults.length > 0) {
      const item = itemAddResults[0];
      const institution = item.institution;
      const institutionId =
        institution && typeof institution.institution_id === "string" && institution.institution_id.length > 0
          ? institution.institution_id
          : null;
      const institutionName =
        institution && typeof institution.name === "string" && institution.name.trim().length > 0
          ? institution.name
          : "Bank";
      return {
        status: "done",
        publicToken: item.public_token,
        institutionId,
        institution: institutionName,
      };
    }
  }

  // No "done" item found; check if any session finished
  const hasFinished = sessions.some((s) => s.finished_at !== null && typeof s.finished_at === "string" && s.finished_at.length > 0);
  if (hasFinished) {
    return { status: "ended" };
  }
  return { status: "waiting" };
}
// FACTORY:END link-result
```

## Diagnosis and fixes (with the output seen)

`plaid-client.ts(269,27): error TS18048: 'item' is possibly 'undefined'` (and line 280).
1. `const item = itemAddResults[0]!;`

## Context

Nothing else.

## Tests

packages/server/src/plaid-client.test.ts Do not read the test files.

## Constraints

Your context window is small: do NOT read any file; call write_function for each marker straight away. Keep each signature and doc comment. Only the imports already in the file. No new module-level functions. Strict TypeScript with noUncheckedIndexedAccess.
