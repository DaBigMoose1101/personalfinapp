# implement plaid-client.ts

target: packages/server/src/plaid-client.ts
markers: create-sign-in-link, needs-sign-in

## Turn 1 (tool_calls)

### Thinking

Let me start by reading the target file to understand the existing code, types, and helpers available.

### Tool read_file

```
{"path":"packages/server/src/plaid-client.ts"}
```

→

```
    1  // The only code that talks to Plaid. No Auth or Transfer products, no /accounts/balance/get.
    2  import type { PlaidAccount, PlaidLiabilities, PlaidTransaction } from "@finapp/shared/plaid-map";
    3  import { z } from "zod";
    4  import type { PlaidKeys } from "./plaid-files.ts";
    5  
    6  export const PLAID_SANDBOX_URL = "https://sandbox.plaid.com";
    7  export const PLAID_TIMEOUT_MS = 30_000;
    8  
    9  /** A failed Plaid call. The message is fixed; `code` is the only detail. */
   10  export class PlaidError extends Error {
   11    override name = "PlaidError";
   12    code: string | null;
   13    constructor(code: string | null) {
   14      super("Plaid request failed");
   15      this.code = code;
   16    }
   17  }
   18  
   19  // Replies: non-strict, only the fields used. Ids are seen by agents outside "untrusted".
   20  const plaidId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/);
   21  const text = z.string().nullish();
   22  const amount = z.number().nullish();
   23  const day = z.iso.date().nullish();
   24  
   25  const accountReply = z.object({
   26    account_id: plaidId,
   27    name: text,
   28    type: z.string(),
   29    subtype: text,
   30    balances: z.object({ available: amount, current: amount, limit: amount, iso_currency_code: text }),
   31  });
   32  
   33  const transactionReply = z.object({
   34    transaction_id: plaidId,
   35    account_id: plaidId,
   36    amount: z.number(),
   37    iso_currency_code: text,
   38    date: z.iso.date(),
   39    authorized_date: day,
   40    name: z.string(),
   41    merchant_name: text,
   42    pending: z.boolean(),
   43    pending_transaction_id: plaidId.nullish(),
   44    personal_finance_category: z.object({ detailed: text }).nullish(),
   45  });
   46  
   47  const payment = { account_id: plaidId.nullable(), next_payment_due_date: day };
   48  
   49  export const linkTokenReply = z.object({ link_token: z.string().min(1), hosted_link_url: z.string() });
   50  export const linkGetReply = z.object({
   51    link_sessions: z
   52      .array(
   53        z.object({
   54          finished_at: text,
   55          results: z
   56            .object({
   57              item_add_results: z
   58                .array(
   59                  z.object({
   60                    public_token: z.string().min(1),
   61                    institution: z.object({ name: text, institution_id: text }).nullish(),
   62                  }),
   63                )
   64                .nullish(),
   65            })
   66            .nullish(),
   67        }),
   68      )
   69      .nullish(),
   70  });
   71  export const exchangeReply = z.object({ item_id: plaidId, access_token: z.string().min(1) });
   72  export const accountsReply = z.object({ accounts: z.array(accountReply) });
   73  export const liabilitiesReply = z.object({
   74    liabilities: z.object({
   75      credit: z
   76        .array(
   77          z.object({
   78            ...payment,
   79            minimum_payment_amount: amount,
   80            aprs: z.array(z.object({ apr_type: z.string(), apr_percentage: amount })).nullish(),
   81          }),
   82        )
   83        .nullish(),
   84      student: z.array(z.object({ ...payment, minimum_payment_amount: amount, interest_rate_percentage: amount })).nullish(),
   85      mortgage: z
   86        .array(z.object({ ...payment, next_monthly_payment: amount, interest_rate: z.object({ percentage: amount }).nullish() }))
   87        .nullish(),
   88    }),
   89  });
   90  /** /item/get: only the Item's error is used. */
   91  export const itemReply = z.object({ item: z.object({ error: z.object({ error_code: text }).nullish() }) });
   92  export const refreshReply = z.object({});
   93  export const syncReply = z.object({
   94    added: z.array(transactionReply),
   95    modified: z.array(transactionReply),
   96    removed: z.array(z.object({ transaction_id: plaidId
```

### Tool read_file

```
{"path":"packages/server/src/plaid-client.test.ts"}
```

→

```
    1  // AC3: the Plaid client, against a fake Plaid on 127.0.0.1.
    2  import { inspect } from "node:util";
    3  import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
    4  import { account, startFakePlaid, transaction, type Answer } from "./fake-plaid.ts";
    5  import { createPlaidClient, isPlaidUrl, PlaidError, type PlaidClient } from "./plaid-client.ts";
    6  
    7  const keys = { clientId: "MARK-client", secret: "MARK-secret" };
    8  const signal = new AbortController().signal;
    9  
   10  let fake: Awaited<ReturnType<typeof startFakePlaid>>;
   11  let next: Answer = {};
   12  let client: PlaidClient;
   13  
   14  beforeAll(async () => {
   15    fake = await startFakePlaid(() => next);
   16    client = createPlaidClient({ keys, baseUrl: fake.url });
   17  });
   18  afterAll(() => fake.close());
   19  beforeEach(() => {
   20    fake.seen.length = 0;
   21    next = {};
   22  });
   23  afterEach(() => vi.restoreAllMocks());
   24  
   25  function sent(path: string, body: unknown) {
   26    expect(fake.seen).toHaveLength(1);
   27    const request = fake.seen[0]!;
   28    expect(request.method).toBe("POST");
   29    expect(request.path).toBe(path);
   30    expect(request.headers).toMatchObject({
   31      "content-type": "application/json",
   32      "plaid-client-id": "MARK-client",
   33      "plaid-secret": "MARK-secret",
   34      "plaid-version": "2020-09-14",
   35    });
   36    expect(JSON.parse(request.body)).toStrictEqual(body);
   37  }
   38  
   39  async function failure(work: Promise<unknown>, code: string | null) {
   40    const error = await work.then(() => null, (e: unknown) => e as PlaidError);
   41    expect(error).toBeInstanceOf(PlaidError);
   42    expect(error?.message).toBe("Plaid request failed");
   43    expect(error?.code).toBe(code);
   44    expect(error?.cause).toBeUndefined();
   45    expect(inspect(error, { depth: 10, showHidden: true })).not.toContain("MARK");
   46  }
   47  
   48  const link = (url: string): Answer => ({ body: { link_token: "link-1", hosted_link_url: url, expiration: "x" } });
   49  
   50  describe("createLink", () => {
   51    it("sends the request and returns the token and address", async () => {
   52      next = link("https://secure.plaid.com/hl/abc");
   53      await expect(client.createLink(signal)).resolves.toStrictEqual({ linkToken: "link-1", url: "https://secure.plaid.com/hl/abc" });
   54      sent("/link/token/create", {
   55        client_name: "Personal Finance",
   56        language: "en",
   57        country_codes: ["US"],
   58        user: { client_user_id: "local-user" },
   59        products: ["transactions"],
   60        required_if_supported_products: ["liabilities"],
   61        transactions: { days_requested: 730 },
   62        hosted_link: {},
   63      });
   64    });
   65  
   66    it.each(["http://secure.plaid.com/x", "https://plaid.com.evil.com/x", "https://evilplaid.com/x", "https://evil.com/?u=plaid.com", "https://plaid.com@evil.com/", "javascript:alert(1)", "data:text/html,x", "/relative", ""])(
   67      "refuses the address %j",
   68      async (url) => {
   69        expect(isPlaidUrl(url)).toBe(false);
   70        next = link(url);
   71        await failure(client.createLink(signal), null);
   72      },
   73    );
   74  
   75    it.each(["https://plaid.com/x", "https://secure.plaid.com/hl/a", "https://a.b.plaid.com"])("accepts %s", (url) => {
   76      expect(isPlaidUrl(url)).toBe(true);
   77    });
   78  });
   79  
   80  describe("createSignInLink", () => {
   81    it("asks for update mode: the access token and no products", async () => {
   82      next = link("https://secure.plaid.com/hl/again");
   83      await expect(client.createSignInLink("access-1", signal)).resolves.toStrictEqual({ linkToken: "link-1", url: "https://secure.plaid.com/hl/again" });
   84      sent("/link/token/create", {
   85        client_name: "Person
```

## Turn 2 (tool_calls)

### Thinking

Now I have a clear understanding of the code. Let me implement the two functions:

1. `createSignInLink`: Similar to `createLink` but for update mode. The body is:
   ```
   { client_name: "Personal Finance", language: "en", country_codes: ["US"],
     user: { client_user_id: "local-user" }, access_token: accessToken, hosted_link: {} }
   ```
   No products, required_if_supported_products, or transactions.
   Returns `{ linkToken: link_token, url: hosted_link_url }`.
   Throws `new PlaidError(null)` if `!isPlaidUrl(hosted_link_url)`.
   Errors from `post` pass through.

2. `needsSignIn`: POST "/item/get" with `{ access_token: accessToken }`.
   Resolves true if `item.error?.error_code` is "ITEM_LOGIN_REQUIRED", or if the call itself rejects with a PlaidError of that code.
   A null or missing item.error, or any other error_code, is false.
   Every other failure rejects as it came.

Let me write these functions now.

### Tool write_function

```
{"marker":"create-sign-in-link","code":"// FACTORY:BEGIN create-sign-in-link\n/**\n * POST \"/link/token/create\" (schema linkTokenReply) in Plaid's update mode, to sign in to a bank\n * again. The body is exactly:\n * { client_name: \"Personal Finance\", language: \"en\", country_codes: [\"US\"],\n *   user: { client_user_id: \"local-user\" }, access_token: accessToken, hosted_link: {} }\n * No products, required_if_supported_products or transactions.\n * Returns { linkToken: link_token, url: hosted_link_url }. Throws new PlaidError(null) if\n * !isPlaidUrl(hosted_link_url). Errors from `post` (PlaidError) pass through.\n */\nexport async function createSignInLink(\n  post: PlaidPost,\n  accessToken: string,\n  signal: AbortSignal,\n): Promise<{ linkToken: string; url: string }> {\n  const result = await post(\n    \"/link/token/create\",\n    {\n      client_name: \"Personal Finance\",\n      language: \"en\",\n      country_codes: [\"US\"],\n      user: { client_user_id: \"local-user\" },\n      access_token: accessToken,\n      hosted_link: {},\n    },\n    linkTokenReply,\n    signal,\n  );\n  if (!isPlaidUrl(result.hosted_link_url)) {\n    throw new PlaidError(null);\n  }\n  return { linkToken: result.link_token, url: result.hosted_link_url };\n}\n// FACTORY:END create-sign-in-link"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

### Tool write_function

```
{"marker":"needs-sign-in","code":"// FACTORY:BEGIN needs-sign-in\n/**\n * POST \"/item/get\" (schema itemReply) with exactly { access_token: accessToken }. Resolves true if\n * item.error?.error_code is \"ITEM_LOGIN_REQUIRED\", and also if the call itself rejects with a\n * PlaidError of that code. A null or missing item.error, or any other error_code, is false.\n * Every other failure rejects as it came (a PlaidError).\n */\nexport async function needsSignIn(post: PlaidPost, accessToken: string, signal: AbortSignal): Promise<boolean> {\n  try {\n    const result = await post(\"/item/get\", { access_token: accessToken }, itemReply, signal);\n    return result.item?.error?.error_code === \"ITEM_LOGIN_REQUIRED\";\n  } catch (error) {\n    if (error instanceof PlaidError && error.code === \"ITEM_LOGIN_REQUIRED\") {\n      return true;\n    }\n    throw error;\n  }\n}\n// FACTORY:END needs-sign-in"}
```

→

```
ERROR: leave the FACTORY marker lines out of your code
```

## Turn 3 (tool_calls)

### Thinking

I need to remove the FACTORY marker lines from my code. Let me rewrite both functions without those lines.

### Tool write_function

```
{"marker":"create-sign-in-link","code":"/**\n * POST \"/link/token/create\" (schema linkTokenReply) in Plaid's update mode, to sign in to a bank\n * again. The body is exactly:\n * { client_name: \"Personal Finance\", language: \"en\", country_codes: [\"US\"],\n *   user: { client_user_id: \"local-user\" }, access_token: accessToken, hosted_link: {} }\n * No products, required_if_supported_products or transactions.\n * Returns { linkToken: link_token, url: hosted_link_url }. Throws new PlaidError(null) if\n * !isPlaidUrl(hosted_link_url). Errors from `post` (PlaidError) pass through.\n */\nexport async function createSignInLink(\n  post: PlaidPost,\n  accessToken: string,\n  signal: AbortSignal,\n): Promise<{ linkToken: string; url: string }> {\n  const result = await post(\n    \"/link/token/create\",\n    {\n      client_name: \"Personal Finance\",\n      language: \"en\",\n      country_codes: [\"US\"],\n      user: { client_user_id: \"local-user\" },\n      access_token: accessToken,\n      hosted_link: {},\n    },\n    linkTokenReply,\n    signal,\n  );\n  if (!isPlaidUrl(result.hosted_link_url)) {\n    throw new PlaidError(null);\n  }\n  return { linkToken: result.link_token, url: result.hosted_link_url };\n}"}
```

→

```
OK: wrote 32 lines between the create-sign-in-link markers; still to write: needs-sign-in
```

### Tool write_function

```
{"marker":"needs-sign-in","code":"/**\n * POST \"/item/get\" (schema itemReply) with exactly { access_token: accessToken }. Resolves true if\n * item.error?.error_code is \"ITEM_LOGIN_REQUIRED\", and also if the call itself rejects with a\n * PlaidError of that code. A null or missing item.error, or any other error_code, is false.\n * Every other failure rejects as it came (a PlaidError).\n */\nexport async function needsSignIn(post: PlaidPost, accessToken: string, signal: AbortSignal): Promise<boolean> {\n  try {\n    const result = await post(\"/item/get\", { access_token: accessToken }, itemReply, signal);\n    return result.item?.error?.error_code === \"ITEM_LOGIN_REQUIRED\";\n  } catch (error) {\n    if (error instanceof PlaidError && error.code === \"ITEM_LOGIN_REQUIRED\") {\n      return true;\n    }\n    throw error;\n  }\n}"}
```

→

```
OK: wrote 17 lines between the needs-sign-in markers; all functions written
```

## Stopped: every marker written
