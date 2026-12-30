// The only code that talks to Plaid. No Auth or Transfer products, no /accounts/balance/get.
import type { PlaidAccount, PlaidLiabilities, PlaidTransaction } from "@finapp/shared/plaid-map";
import { z } from "zod";
import type { PlaidKeys } from "./plaid-files.ts";

export const PLAID_SANDBOX_URL = "https://sandbox.plaid.com";
export const PLAID_TIMEOUT_MS = 30_000;

/** A failed Plaid call. The message is fixed; `code` is the only detail. */
export class PlaidError extends Error {
  override name = "PlaidError";
  code: string | null;
  constructor(code: string | null) {
    super("Plaid request failed");
    this.code = code;
  }
}

// Replies: non-strict, only the fields used. Ids are seen by agents outside "untrusted".
const plaidId = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,99}$/);
const text = z.string().nullish();
const amount = z.number().nullish();
const day = z.iso.date().nullish();

const accountReply = z.object({
  account_id: plaidId,
  name: text,
  type: z.string(),
  subtype: text,
  balances: z.object({ available: amount, current: amount, limit: amount, iso_currency_code: text }),
});

const transactionReply = z.object({
  transaction_id: plaidId,
  account_id: plaidId,
  amount: z.number(),
  iso_currency_code: text,
  date: z.iso.date(),
  authorized_date: day,
  name: z.string(),
  merchant_name: text,
  pending: z.boolean(),
  pending_transaction_id: plaidId.nullish(),
  personal_finance_category: z.object({ detailed: text }).nullish(),
});

const payment = { account_id: plaidId.nullable(), next_payment_due_date: day };

export const linkTokenReply = z.object({ link_token: z.string().min(1), hosted_link_url: z.string() });
export const linkGetReply = z.object({
  link_sessions: z
    .array(
      z.object({
        finished_at: text,
        results: z
          .object({
            item_add_results: z
              .array(
                z.object({
                  public_token: z.string().min(1),
                  institution: z.object({ name: text, institution_id: text }).nullish(),
                }),
              )
              .nullish(),
          })
          .nullish(),
      }),
    )
    .nullish(),
});
export const exchangeReply = z.object({ item_id: plaidId, access_token: z.string().min(1) });
export const accountsReply = z.object({ accounts: z.array(accountReply) });
export const liabilitiesReply = z.object({
  liabilities: z.object({
    credit: z
      .array(
        z.object({
          ...payment,
          minimum_payment_amount: amount,
          aprs: z.array(z.object({ apr_type: z.string(), apr_percentage: amount })).nullish(),
        }),
      )
      .nullish(),
    student: z.array(z.object({ ...payment, minimum_payment_amount: amount, interest_rate_percentage: amount })).nullish(),
    mortgage: z
      .array(z.object({ ...payment, next_monthly_payment: amount, interest_rate: z.object({ percentage: amount }).nullish() }))
      .nullish(),
  }),
});
/** /item/get: only the Item's error is used. */
export const itemReply = z.object({ item: z.object({ error: z.object({ error_code: text }).nullish() }) });
export const refreshReply = z.object({});
/** /item/remove: nothing in the reply is used. */
export const removeItemReply = z.object({});
export const syncReply = z.object({
  added: z.array(transactionReply),
  modified: z.array(transactionReply),
  removed: z.array(z.object({ transaction_id: plaidId })),
  next_cursor: z.string(),
  has_more: z.boolean(),
  transactions_update_status: text,
});

export type LinkResult =
  | { status: "waiting" }
  | { status: "ended" }
  | { status: "done"; publicToken: string; institutionId: string | null; institution: string };

export type TransactionPage = {
  added: PlaidTransaction[];
  modified: PlaidTransaction[];
  removed: { transaction_id: string }[];
  next_cursor: string;
  has_more: boolean;
  transactions_update_status?: string | null;
};

export type PlaidClient = {
  createLink(signal: AbortSignal): Promise<{ linkToken: string; url: string }>;
  createSignInLink(accessToken: string, signal: AbortSignal): Promise<{ linkToken: string; url: string }>;
  needsSignIn(accessToken: string, signal: AbortSignal): Promise<boolean>;
  linkResult(linkToken: string, signal: AbortSignal): Promise<LinkResult>;
  exchange(publicToken: string, signal: AbortSignal): Promise<{ itemId: string; accessToken: string }>;
  accounts(accessToken: string, signal: AbortSignal): Promise<PlaidAccount[]>;
  liabilities(accessToken: string, signal: AbortSignal): Promise<PlaidLiabilities>;
  refresh(accessToken: string, signal: AbortSignal): Promise<void>;
  transactionPage(accessToken: string, cursor: string | null, signal: AbortSignal): Promise<TransactionPage>;
  removeItem(accessToken: string, signal: AbortSignal): Promise<void>;
};

/** One Plaid call: POST `body` to `path` and check the reply with `schema`. */
export type PlaidPost = <T>(path: string, body: object, schema: z.ZodType<T>, signal: AbortSignal) => Promise<T>;

/**
 * The PlaidPost for one set of keys. Each call does fetch(baseUrl + path) with method "POST",
 * body JSON.stringify(body), redirect "error", the headers "Content-Type": "application/json",
 * "PLAID-CLIENT-ID": keys.clientId, "PLAID-SECRET": keys.secret, "Plaid-Version": "2020-09-14",
 * and signal AbortSignal.any([signal, AbortSignal.timeout(PLAID_TIMEOUT_MS)]).
 * Resolves with schema's parsed data for a 2xx reply that passes it. Rejects only with PlaidError:
 * - fetch or reading the body fails (network, redirect, timeout, abort, a bad header value):
 *   code "UNREACHABLE";
 * - the body is not JSON: null;
 * - a non-2xx status: the body's error_code if it is a string matching /^[A-Z_]{1,80}$/, else null;
 * - a 2xx body that fails schema: null.
 * Never puts keys, tokens, the body or a caught error (no `cause`) in the error, and logs nothing.
 */
export function plaidPost(keys: PlaidKeys, baseUrl: string): PlaidPost {
  return async <T>(path: string, body: object, schema: z.ZodType<T>, signal: AbortSignal): Promise<T> => {
    const combinedSignal = AbortSignal.any([signal, AbortSignal.timeout(PLAID_TIMEOUT_MS)]);
    let response: Response;
    try {
      response = await fetch(baseUrl + path, {
        method: "POST",
        body: JSON.stringify(body),
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          "PLAID-CLIENT-ID": keys.clientId,
          "PLAID-SECRET": keys.secret,
          "Plaid-Version": "2020-09-14",
        },
        signal: combinedSignal,
      });
    } catch {
      throw new PlaidError("UNREACHABLE");
    }

    let text: string;
    try {
      text = await response.text();
    } catch {
      throw new PlaidError("UNREACHABLE");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new PlaidError(null);
    }

    if (!response.ok) {
      const errorCode =
        typeof parsed === "object" && parsed !== null && "error_code" in parsed && typeof parsed.error_code === "string"
          ? parsed.error_code
          : null;
      if (typeof errorCode === "string" && /^[A-Z_]{1,80}$/.test(errorCode)) {
        throw new PlaidError(errorCode);
      }
      throw new PlaidError(null);
    }

    const result = schema.safeParse(parsed);
    if (!result.success) {
      throw new PlaidError(null);
    }
    return result.data;
  };
}

/**
 * True only if `url` parses with new URL, its protocol is "https:" and its hostname is "plaid.com"
 * or ends with ".plaid.com". Never throws.
 */
export function isPlaidUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return false;
    const hostname = parsed.hostname;
    if (hostname === "plaid.com") return true;
    if (hostname.endsWith(".plaid.com")) return true;
    return false;
  } catch {
    return false;
  }
}

/**
 * POST "/link/token/create" (schema linkTokenReply) with exactly this body:
 * { client_name: "Personal Finance", language: "en", country_codes: ["US"],
 *   user: { client_user_id: "local-user" }, products: ["transactions"],
 *   required_if_supported_products: ["liabilities"], transactions: { days_requested: 730 },
 *   hosted_link: {} }
 * Returns { linkToken: link_token, url: hosted_link_url }. Throws new PlaidError(null) if
 * !isPlaidUrl(hosted_link_url). The client id and secret are sent as headers by `post`, not here.
 */
export async function createLink(post: PlaidPost, signal: AbortSignal): Promise<{ linkToken: string; url: string }> {
  const result = await post(
    "/link/token/create",
    {
      client_name: "Personal Finance",
      language: "en",
      country_codes: ["US"],
      user: { client_user_id: "local-user" },
      products: ["transactions"],
      required_if_supported_products: ["liabilities"],
      transactions: { days_requested: 730 },
      hosted_link: {},
    },
    linkTokenReply,
    signal,
  );
  if (!isPlaidUrl(result.hosted_link_url)) {
    throw new PlaidError(null);
  }
  return { linkToken: result.link_token, url: result.hosted_link_url };
}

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
      const item = itemAddResults[0]!;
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

/**
 * POST "/link/token/create" (schema linkTokenReply) in Plaid's update mode, to sign in to a bank
 * again. The body is exactly:
 * { client_name: "Personal Finance", language: "en", country_codes: ["US"],
 *   user: { client_user_id: "local-user" }, access_token: accessToken, hosted_link: {} }
 * No products, required_if_supported_products or transactions.
 * Returns { linkToken: link_token, url: hosted_link_url }. Throws new PlaidError(null) if
 * !isPlaidUrl(hosted_link_url). Errors from `post` (PlaidError) pass through.
 */
export async function createSignInLink(
  post: PlaidPost,
  accessToken: string,
  signal: AbortSignal,
): Promise<{ linkToken: string; url: string }> {
  const result = await post(
    "/link/token/create",
    {
      client_name: "Personal Finance",
      language: "en",
      country_codes: ["US"],
      user: { client_user_id: "local-user" },
      access_token: accessToken,
      hosted_link: {},
    },
    linkTokenReply,
    signal,
  );
  if (!isPlaidUrl(result.hosted_link_url)) {
    throw new PlaidError(null);
  }
  return { linkToken: result.link_token, url: result.hosted_link_url };
}

/**
 * POST "/item/get" (schema itemReply) with exactly { access_token: accessToken }. Resolves true if
 * item.error?.error_code is "ITEM_LOGIN_REQUIRED", and also if the call itself rejects with a
 * PlaidError of that code. A null or missing item.error, or any other error_code, is false.
 * Every other failure rejects as it came (a PlaidError).
 */
export async function needsSignIn(post: PlaidPost, accessToken: string, signal: AbortSignal): Promise<boolean> {
  try {
    const result = await post("/item/get", { access_token: accessToken }, itemReply, signal);
    return result.item?.error?.error_code === "ITEM_LOGIN_REQUIRED";
  } catch (error) {
    if (error instanceof PlaidError && error.code === "ITEM_LOGIN_REQUIRED") {
      return true;
    }
    throw error;
  }
}

// FACTORY:BEGIN remove-item
/**
 * Removes the Item at Plaid, which ends the access token. POST "/item/remove" (schema
 * removeItemReply) with exactly { access_token: accessToken }. Resolves undefined. Errors from
 * `post` (PlaidError) pass through.
 */
export async function removeItem(post: PlaidPost, accessToken: string, signal: AbortSignal): Promise<void> {
  await post("/item/remove", { access_token: accessToken }, removeItemReply, signal);
}
// FACTORY:END remove-item

/**
 * The PlaidClient over plaidPost(keys, baseUrl ?? PLAID_SANDBOX_URL). Returns an object with:
 * - createLink(signal): createLink(post, signal);
 * - linkResult(linkToken, signal): linkResult(post, linkToken, signal);
 * - createSignInLink(accessToken, signal) and needsSignIn(accessToken, signal): the module
 *   functions of those names, given post;
 * - exchange(publicToken, signal): POST "/item/public_token/exchange" { public_token: publicToken }
 *   (exchangeReply), returning { itemId: item_id, accessToken: access_token };
 * - accounts(accessToken, signal): POST "/accounts/get" { access_token: accessToken }
 *   (accountsReply), returning `accounts`;
 * - liabilities(accessToken, signal): POST "/liabilities/get" { access_token } (liabilitiesReply),
 *   returning `liabilities`;
 * - refresh(accessToken, signal): POST "/transactions/refresh" { access_token } (refreshReply),
 *   resolving undefined;
 * - transactionPage(accessToken, cursor, signal): POST "/transactions/sync" (syncReply) with
 *   { access_token, count: 500 } and also `cursor` only when cursor is not null; returns the reply;
 * - removeItem(accessToken, signal): the module function of that name, given post.
 * Inside the object, the method names createLink and linkResult do not shadow the module functions
 * when written as arrow properties (createLink: (signal) => createLink(post, signal)).
 */
export function createPlaidClient(options: { keys: PlaidKeys; baseUrl?: string }): PlaidClient {
  const post = plaidPost(options.keys, options.baseUrl ?? PLAID_SANDBOX_URL);

  return {
    removeItem: (accessToken: string, signal: AbortSignal) => removeItem(post, accessToken, signal),
    createLink: (signal: AbortSignal) => createLink(post, signal),
    createSignInLink: (accessToken: string, signal: AbortSignal) => createSignInLink(post, accessToken, signal),
    needsSignIn: (accessToken: string, signal: AbortSignal) => needsSignIn(post, accessToken, signal),
    linkResult: (linkToken: string, signal: AbortSignal) => linkResult(post, linkToken, signal),
    exchange: (publicToken: string, signal: AbortSignal) =>
      post("/item/public_token/exchange", { public_token: publicToken }, exchangeReply, signal).then((r) => ({
        itemId: r.item_id,
        accessToken: r.access_token,
      })),
    accounts: (accessToken: string, signal: AbortSignal) =>
      post("/accounts/get", { access_token: accessToken }, accountsReply, signal).then((r) => r.accounts),
    liabilities: (accessToken: string, signal: AbortSignal) =>
      post("/liabilities/get", { access_token: accessToken }, liabilitiesReply, signal).then((r) => r.liabilities),
    refresh: (accessToken: string, signal: AbortSignal) =>
      post("/transactions/refresh", { access_token: accessToken }, refreshReply, signal).then(() => undefined),
    transactionPage: (accessToken: string, cursor: string | null, signal: AbortSignal) =>
      post(
        "/transactions/sync",
        cursor !== null ? { access_token: accessToken, count: 500, cursor } : { access_token: accessToken, count: 500 },
        syncReply,
        signal,
      ),
  };
}
