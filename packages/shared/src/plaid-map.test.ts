// AC4: Plaid's records as the app's.
import { describe, expect, it } from "vitest";
import {
  mapAccount,
  mapLiabilities,
  mapTransaction,
  moveCategory,
  toCents,
  type PlaidAccount,
  type PlaidTransaction,
} from "./plaid-map.ts";

describe("toCents", () => {
  it.each([[0.29, 29], [19.99, 1999], [1.1, 110], [-1.1, -110], [0, 0], [56302.06, 5630206]])("%s", (amount, cents) => {
    expect(toCents(amount)).toBe(cents);
  });

  it("never gives -0", () => {
    expect(Object.is(toCents(-0), 0)).toBe(true);
    expect(Object.is(toCents(-0.001), 0)).toBe(true);
  });

  it.each([1e20, -1e20, NaN, Infinity])("refuses %s", (amount) => {
    expect(() => toCents(amount)).toThrow(RangeError);
  });
});

const account = (fields: Partial<PlaidAccount> = {}, balances: Partial<PlaidAccount["balances"]> = {}): PlaidAccount => ({
  account_id: "a1",
  name: "Everyday",
  type: "depository",
  subtype: "checking",
  ...fields,
  balances: { current: 100, available: 90, limit: 500, iso_currency_code: "USD", ...balances },
});

describe("mapAccount", () => {
  it("maps a checking account and keeps no mask", () => {
    expect(mapAccount({ ...account(), mask: "0000" } as PlaidAccount, "Bank")).toStrictEqual({
      id: "a1", name: "Everyday", institution: "Bank", type: "checking", balanceCents: 10000, creditLimitCents: null,
    });
  });

  it.each(["savings", "cd", "money market", "hsa"])("%s is savings", (subtype) => {
    expect(mapAccount(account({ subtype }), "B")?.type).toBe("savings");
  });

  it.each(["checking", "prepaid", null])("depository %s is checking", (subtype) => {
    expect(mapAccount(account({ subtype }), "B")?.type).toBe("checking");
  });

  it("negates debt on credit and loan", () => {
    expect(mapAccount(account({ type: "credit" }, { current: 410.5 }), "B")).toMatchObject({
      type: "credit", balanceCents: -41050, creditLimitCents: 50000,
    });
    expect(mapAccount(account({ type: "loan" }, { current: 65262 }), "B")).toMatchObject({
      type: "loan", balanceCents: -6526200, creditLimitCents: null,
    });
  });

  it("gives an overpaid card a positive balance, and a zero one 0", () => {
    expect(mapAccount(account({ type: "credit" }, { current: -25 }), "B")?.balanceCents).toBe(2500);
    expect(Object.is(mapAccount(account({ type: "credit" }, { current: 0 }), "B")?.balanceCents, 0)).toBe(true);
  });

  it.each([null, undefined, -1])("credit limit %s is null", (limit) => {
    expect(mapAccount(account({ type: "credit" }, { limit }), "B")?.creditLimitCents).toBeNull();
  });

  it("uses available only for checking and savings", () => {
    expect(mapAccount(account({}, { current: null }), "B")?.balanceCents).toBe(9000);
    expect(mapAccount(account({ subtype: "savings" }, { current: undefined }), "B")?.balanceCents).toBe(9000);
    expect(mapAccount(account({ type: "credit" }, { current: null }), "B")).toBeNull();
    expect(mapAccount(account({ type: "loan" }, { current: null }), "B")).toBeNull();
    expect(mapAccount(account({}, { current: null, available: null }), "B")).toBeNull();
  });

  it.each(["investment", "brokerage", "other"])("skips type %s", (type) => {
    expect(mapAccount(account({ type }), "B")).toBeNull();
  });

  it.each(["EUR", null, undefined])("skips currency %s", (iso_currency_code) => {
    expect(mapAccount(account({}, { iso_currency_code }), "B")).toBeNull();
  });

  it.each(["", "   ", null, undefined])("names a blank %j account Account", (name) => {
    expect(mapAccount(account({ name }), "B")?.name).toBe("Account");
  });
});

const tx = (fields: Partial<PlaidTransaction> = {}): PlaidTransaction => ({
  transaction_id: "t1",
  account_id: "a1",
  amount: 19.99,
  iso_currency_code: "USD",
  date: "2026-03-12",
  authorized_date: "2026-03-10",
  name: "CARD PURCHASE 123",
  merchant_name: "  Coffee  ",
  pending: true,
  pending_transaction_id: "p0",
  ...fields,
});

describe("mapTransaction", () => {
  it("flips the sign and dates it when made", () => {
    expect(mapTransaction(tx())).toStrictEqual({
      id: "t1", accountId: "a1", date: "2026-03-10", amountCents: -1999, description: "CARD PURCHASE 123",
      merchant: "Coffee", pending: true, pendingTransactionId: "p0",
    });
  });

  it("uses date without authorized_date, and makes money in positive", () => {
    expect(mapTransaction(tx({ authorized_date: null, amount: -1000 }))).toMatchObject({ date: "2026-03-12", amountCents: 100000 });
    expect(mapTransaction(tx({ authorized_date: undefined }))?.date).toBe("2026-03-12");
  });

  it.each(["", "  ", null, undefined])("has no merchant for %j", (merchant_name) => {
    expect(mapTransaction(tx({ merchant_name }))?.merchant).toBeNull();
  });

  it("has no pending id when missing", () => {
    expect(mapTransaction(tx({ pending_transaction_id: undefined }))?.pendingTransactionId).toBeNull();
  });

  it.each(["CAD", null, undefined])("skips currency %s", (iso_currency_code) => {
    expect(mapTransaction(tx({ iso_currency_code }))).toBeNull();
  });
});

describe("mapLiabilities", () => {
  it("maps all three kinds", () => {
    expect(mapLiabilities({
      credit: [{
        account_id: "c",
        aprs: [{ apr_type: "cash_apr", apr_percentage: 27.95 }, { apr_type: "purchase_apr", apr_percentage: 12.5 }],
        minimum_payment_amount: 20, next_payment_due_date: "2026-05-28",
      }],
      student: [{ account_id: "s", interest_rate_percentage: 5.25, minimum_payment_amount: 25, next_payment_due_date: "2026-05-01" }],
      mortgage: [{ account_id: "m", interest_rate: { percentage: 3.99 }, next_monthly_payment: 3141.54, next_payment_due_date: "2026-06-15" }],
    })).toStrictEqual([
      { accountId: "c", aprPercent: 12.5, minimumPaymentCents: 2000, nextPaymentDueDate: "2026-05-28" },
      { accountId: "s", aprPercent: 5.25, minimumPaymentCents: 2500, nextPaymentDueDate: "2026-05-01" },
      { accountId: "m", aprPercent: 3.99, minimumPaymentCents: 314154, nextPaymentDueDate: "2026-06-15" },
    ]);
  });

  it("gives null for missing and negative values", () => {
    const none = { aprPercent: null, minimumPaymentCents: null, nextPaymentDueDate: null };
    expect(mapLiabilities({
      credit: [{ account_id: "c", aprs: [{ apr_type: "cash_apr", apr_percentage: 1 }] }],
      student: [{ account_id: "s", interest_rate_percentage: -1, minimum_payment_amount: -5, next_payment_due_date: null }],
      mortgage: [{ account_id: "m", interest_rate: null, next_monthly_payment: null }],
    })).toStrictEqual([{ accountId: "c", ...none }, { accountId: "s", ...none }, { accountId: "m", ...none }]);
    expect(mapLiabilities({ credit: [{ account_id: "c", aprs: null }] })).toStrictEqual([{ accountId: "c", ...none }]);
  });

  it("treats a null list as empty, skips no account, and keeps the first per account", () => {
    expect(mapLiabilities({ credit: null, student: null, mortgage: null })).toEqual([]);
    expect(mapLiabilities({})).toEqual([]);
    const result = mapLiabilities({
      student: [
        { account_id: null, minimum_payment_amount: 1 },
        { account_id: "s", minimum_payment_amount: 2 },
        { account_id: "s", minimum_payment_amount: 3 },
      ],
      mortgage: [{ account_id: "s", next_monthly_payment: 4 }],
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.minimumPaymentCents).toBe(200);
  });
});

describe("moveCategory", () => {
  it.each([
    ["LOAN_PAYMENTS_CREDIT_CARD_PAYMENT", "card_payment"],
    ["LOAN_PAYMENTS_CAR_PAYMENT", "loan_payment"],
    ["LOAN_PAYMENTS_MORTGAGE_PAYMENT", "loan_payment"],
    ["TRANSFER_IN_ACCOUNT_TRANSFER", "transfer"],
    ["TRANSFER_IN_SAVINGS", "transfer"],
    ["TRANSFER_OUT_ACCOUNT_TRANSFER", "transfer"],
    ["TRANSFER_OUT_SAVINGS", "transfer"],
    ["TRANSFER_OUT_WITHDRAWAL", null],
    ["TRANSFER_IN_DEPOSIT", null],
    ["FOOD_AND_DRINK_COFFEE", null],
    ["", null],
    [null, null],
  ])("%s", (detailed, category) => {
    expect(moveCategory(detailed)).toBe(category);
  });
});
