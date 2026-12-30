// Spec 022, AC2: the amount, currency and refund checks.
import { describe, expect, it } from "vitest";
import {
  checkReceiptAmount,
  findNumbers,
  findOccurrences,
  markerAfter,
  markerBefore,
  mentionsRefund,
  refundMask,
  textCurrencies,
} from "./receipt-check.ts";
import { sampleBodies } from "../../server/src/sample-mail.ts";

describe("findNumbers", () => {
  it.each([
    ["45", [4500]],
    ["22.50", [2250]],
    ["1,234.56", [123456]],
    ["12,345,678", [1234567800]],
    ["total 22.50.", [2250]],
    ["$0.05 and $7", [5, 700]],
    ["2026-12-30", [202600, 1200, 3000]],
    ["22,50", []],
    ["1.234,56", []],
    ["12.345", []],
    ["1.5", []],
    ["1,23.00", []],
    ["1.2.3", []],
    ["9".repeat(30), []],
    [".45 USD", []],
    ["$.45", []],
    [",45 USD", []],
    ["a .45 and $7", [700]],
    ["$1 234.56", []],
    ["$1\u00a0234.56", []],
    ["$1\u2009234", []],
    ["$1\u202f234,56", []],
    ["EUR 12 345", []],
    ["-$ 1 234 567.89", []],
    ["$1 234 then $8", [800]],
    ["$1 234.56 789", [78900]],
    ["2 150.00 USD", [200, 15000]],
    ["$1\n234.56", [100, 23456]],
    ["$1  234.56", [100, 23456]],
    ["$1 2345", [100, 234500]],
    ["$1234 567", [123400, 56700]],
    ["none", []],
  ])("%s", (text, cents) => {
    expect(findNumbers(text).map((n) => n.cents)).toEqual(cents);
  });

  it("gives positions and whether there were decimals", () => {
    expect(findNumbers("a 5 b 1,000.00")).toEqual([
      { cents: 500, start: 2, end: 3, twoDecimals: false },
      { cents: 100000, start: 6, end: 14, twoDecimals: true },
    ]);
  });
});

/** The marker before the first digit of `text`. */
const before = (text: string) => markerBefore(text, text.search(/\d/));

describe("markerBefore", () => {
  it.each([
    ["$45", "dollar", false],
    ["$ 45", "dollar", false],
    ["Total$45", "dollar", false],
    ["XC$45", "dollar", false],
    ["US$45", "usd", false],
    ["US$ 45", "usd", false],
    ["USD 45", "usd", false],
    ["USD45", "usd", false],
    ["C$45", "foreign", false],
    ["CA$45", "foreign", false],
    ["AU$ 45", "foreign", false],
    ["HK$45", "foreign", false],
    ["R$45", "foreign", false],
    ["MXN$45", "foreign", false],
    ["NT$45", "foreign", false],
    ["€45", "foreign", false],
    ["£ 45", "foreign", false],
    ["¥45", "foreign", false],
    ["EUR 45", "foreign", false],
    ["GBP45", "foreign", false],
    ["XEUR 45", null, false],
    ["kr 45", null, false],
    ["45", null, false],
    ["$  45", null, false],
    ["-45", null, true],
    ["\u221245", null, true],
    ["-$45", "dollar", true],
    ["$-45", "dollar", true],
    ["-$ 45", "dollar", true],
    ["\u2212US$45", "usd", true],
    ["-USD 45", "usd", true],
    ["- $45", "dollar", false],
    ["Total - 45", null, false],
  ])("%s", (text, currency, credit) => {
    expect(before(text)).toEqual({ currency, credit });
  });
});

describe("markerAfter", () => {
  const after = (text: string) => markerAfter(text, findNumbers(text)[0]!.end);
  it.each([
    ["22.50 USD", "usd"],
    ["22.50USD", "usd"],
    ["22.50 EUR", "foreign"],
    ["22.50 CAD", "foreign"],
    ["22.50€", "foreign"],
    ["22.50 £", "foreign"],
    ["5.00 C$", "foreign"],
    ["22.50 USD.", "usd"],
    ["10.00 USD 5.00", null],
    ["10.00 EUR 5.00", null],
    ["10.00 € 5.00", null],
    ["10.00 USD -5.00", null],
    ["5.00 C$ 6.00", null],
    ["5.00 $", null],
    ["22.50 EUROS", "foreign"],
    ["22.50 EURX", null],
    ["22.50\nEUR", "foreign"],
    ["22.50\n€", "foreign"],
    ["22.50\nUSD", null],
    ["22.50 USDA", null],
    ["22.50 EUR\n1 item", "foreign"],
    ["22.50 EUR\r\n1 item", "foreign"],
    ["22.50 EUR\r1", "foreign"],
    ["22.50 \u20ac\n1 item", "foreign"],
    ["22.50 USD\n5.00", "usd"],
    ["5.00 C$\n6.00", "foreign"],
    ["10.00 USD -\n5.00", "usd"],
    ["10.00\nEUR 5.00", null],
    ["22.50  USD", null],
    ["22.50 total", null],
    ["22.50", null],
  ])("%s", (text, marker) => {
    expect(after(text)).toBe(marker);
  });
});

describe("textCurrencies", () => {
  it.each([
    ["Total $5", true],
    ["Total $5 in CAD", false],
    ["C$5 and more", false],
    ["amounts in AUD", false],
    ["€3 and $5", true],
    ["$5 or 4 EUR", true],
    ["Total 5.00 USD", true],
    ["no money here", true],
    ["cad $5", true],
  ])("%s", (text, bareDollarIsUsd) => {
    expect(textCurrencies(text)).toEqual({ bareDollarIsUsd });
  });
});

describe("findOccurrences", () => {
  const all = { bareDollarIsUsd: true };
  const none = { bareDollarIsUsd: false };

  it("leaves out a whole number without a marker", () => {
    const text = "a $5 b 5.00 c 5 d $6";
    expect(findOccurrences(text, 500, all)).toEqual([
      { start: 3, usd: true, foreign: false, credit: false },
      { start: 7, usd: false, foreign: false, credit: false },
    ]);
  });

  it("follows what the text says about currencies", () => {
    expect(findOccurrences("$5 and 5.00", 500, none).map((o) => [o.usd, o.foreign])).toEqual([[false, false], [false, false]]);
    expect(findOccurrences("US$5 and 5 USD", 500, none).map((o) => o.usd)).toEqual([true, true]);
  });

  it("never takes an amount without its own marker as USD", () => {
    // The USD here belongs to the number after it, so only that one is marked.
    const text = "5.00 USD 5.00 kr 5.00";
    expect(findOccurrences(text, 500, all).map((o) => o.usd)).toEqual([false, true, false]);
  });

  it("lets foreign beat USD, and marks credits", () => {
    expect(findOccurrences("$5.00 CAD", 500, all)).toEqual([{ start: 1, usd: false, foreign: true, credit: false }]);
    expect(findOccurrences("-$5.00", 500, all)).toEqual([{ start: 2, usd: true, foreign: false, credit: true }]);
  });
});

describe("mentionsRefund", () => {
  it.each(["refund", "Refunds", "REFUNDED", "refunding", "Reversal", "chargeback", "Money back", "money\nback", "Credited.", "a refund policy and a refund"])(
    "true for %s",
    (text) => expect(mentionsRefund(text)).toBe(true),
  );
  it.each(["", "refundable", "non-refundable", "Refund policy", "refund policies", "Returns and refunds", "returns & refunds", "Refund policy | Refund policy", "Returns & refunds. Returns & refunds.", "refund policies, refund policies", "returns and refunds and returns and refunds", "refunder", "prerefund", "credit card"])(
    "false for %s",
    (text) => expect(mentionsRefund(text)).toBe(false),
  );
});

describe("refundMask", () => {
  it("marks a refund line and the next non-blank line", () => {
    const body = "a\nrefund\n\nb\nc";
    const mask = refundMask(body);
    expect(mask).toHaveLength(body.length);
    expect([mask[0], mask[2], mask[body.indexOf("b")], mask[body.indexOf("c")]]).toEqual([0, 1, 1, 0]);
  });
});

describe("checkReceiptAmount", () => {
  it.each([
    ["Receipt", "Total $22.50", 2250, "ok"],
    ["Receipt", "Total US$22.50", 2250, "ok"],
    ["Receipt", "Total USD 25.50", 2550, "ok"],
    ["Receipt", "Total 25.50 USD", 2550, "ok"],
    ["Receipt", "Total $45", 4500, "ok"],
    ["Receipt", "Total$5.00", 500, "ok"],
    ["Receipt", "Tax $1.00\nTotal 45.00", 4500, "not-usd"],
    ["Receipt", "Total 22.50 euros\nSave $1 today", 2250, "not-usd"],
    ["Receipt", "Total 500.00 kr\nSave $5", 50000, "not-usd"],
    ["Receipt", "Total Rs. 500.00\nSave $5", 50000, "not-usd"],
    ["Receipt", "Total | 22.50 | eur\nSave $5", 2250, "not-usd"],
    ["Receipt", "Total 45.00\nSave $5", 4500, "not-usd"],
    ["Receipt USD", "Total 45.00", 4500, "not-usd"],
    ["Receipt", "Total $45.00", 4500, "ok"],
    ["Receipt", "$22.50\nEUR", 2250, "not-usd"],
    ["Receipt", "Total $22.50\nEUR", 2250, "not-usd"],
    ["Receipt", "$22.50\n€", 2250, "not-usd"],
    ["Receipt", "$22.50\nGBP", 2250, "not-usd"],
    ["Receipt", "USD 22.50\n€", 2250, "not-usd"],
    ["Receipt", "USD 22.50\nGBP", 2250, "not-usd"],
    ["Receipt", "Total\n22.50\nEUR\nSave $22.50", 2250, "not-usd"],
    ["Receipt", "Total AU $22.50", 2250, "not-usd"],
    ["Receipt", "Total CA $22.50", 2250, "not-usd"],
    ["Receipt", "Total HK $22.50", 2250, "not-usd"],
    ["Receipt", "Total MX $22.50", 2250, "not-usd"],
    ["Receipt", "Total C $22.50", 2250, "not-usd"],
    ["Receipt", "Total NZ $22.50", 2250, "not-usd"],
    ["Receipt", "Total SG $22.50", 2250, "not-usd"],
    ["Receipt", "Total NT $22.50", 2250, "not-usd"],
    ["Receipt", "Total AU $ 22.50", 2250, "not-usd"],
    ["Receipt", "Plan A $22.50", 2250, "ok"],
    ["Receipt", "Item S $22.50", 2250, "ok"],
    ["Receipt", "Item R $22.50", 2250, "ok"],
    ["Receipt", "Total US $22.50", 2250, "ok"],
    ["Receipt", "Vitamin C $3.00\nTotal $22.50", 2250, "ok"],
    ["Receipt", "ABC $22.50", 2250, "ok"],
    ["Receipt", "Total ARS $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 ARS", 2250, "not-usd"],
    ["Receipt", "Total BBD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 BBD", 2250, "not-usd"],
    ["Receipt", "Total BMD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 BMD", 2250, "not-usd"],
    ["Receipt", "Total BND $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 BND", 2250, "not-usd"],
    ["Receipt", "Total BSD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 BSD", 2250, "not-usd"],
    ["Receipt", "Total BZD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 BZD", 2250, "not-usd"],
    ["Receipt", "Total CLP $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 CLP", 2250, "not-usd"],
    ["Receipt", "Total COP $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 COP", 2250, "not-usd"],
    ["Receipt", "Total CVE $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 CVE", 2250, "not-usd"],
    ["Receipt", "Total DOP $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 DOP", 2250, "not-usd"],
    ["Receipt", "Total FJD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 FJD", 2250, "not-usd"],
    ["Receipt", "Total GYD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 GYD", 2250, "not-usd"],
    ["Receipt", "Total JMD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 JMD", 2250, "not-usd"],
    ["Receipt", "Total KYD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 KYD", 2250, "not-usd"],
    ["Receipt", "Total LRD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 LRD", 2250, "not-usd"],
    ["Receipt", "Total NAD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 NAD", 2250, "not-usd"],
    ["Receipt", "Total SBD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 SBD", 2250, "not-usd"],
    ["Receipt", "Total SRD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 SRD", 2250, "not-usd"],
    ["Receipt", "Total TTD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 TTD", 2250, "not-usd"],
    ["Receipt", "Total UYU $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 UYU", 2250, "not-usd"],
    ["Receipt", "Total XCD $22.50", 2250, "not-usd"],
    ["Receipt", "Total $22.50 XCD", 2250, "not-usd"],
    ["Receipt", "CUP $22.50", 2250, "ok"],
    ["Receipt", "TOP $22.50", 2250, "ok"],
    ["Receipt", "Total $22.50 peso", 2250, "not-usd"],
    ["Receipt", "Total $22.50 pesos", 2250, "not-usd"],
    ["Receipt", "Total $22.50 PESOS", 2250, "not-usd"],
    ["Receipt", "Total $22.50 euro", 2250, "not-usd"],
    ["Receipt", "Total $22.50 Euros", 2250, "not-usd"],
    ["Receipt", "Total $22.50 pounds", 2250, "not-usd"],
    ["Receipt", "Total $22.50 yen", 2250, "not-usd"],
    ["Receipt", "Total $22.50 yuan", 2250, "not-usd"],
    ["Receipt", "Total $22.50 rupee", 2250, "not-usd"],
    ["Receipt", "Total $22.50 rupees", 2250, "not-usd"],
    ["Receipt", "Total $22.50 reais", 2250, "not-usd"],
    ["Receipt", "Total $22.50 krona", 2250, "not-usd"],
    ["Receipt", "Total $22.50 kronor", 2250, "not-usd"],
    ["Receipt", "Total $22.50 krone", 2250, "not-usd"],
    ["Receipt", "Total $22.50 kroner", 2250, "not-usd"],
    ["Receipt", "Total $22.50 franc", 2250, "not-usd"],
    ["Receipt", "Total $22.50 francs", 2250, "not-usd"],
    ["Receipt", "Total $22.50 Canadian dollars", 2250, "not-usd"],
    ["Receipt", "Total $22.50 Australian dollar", 2250, "not-usd"],
    ["Receipt", "Total $22.50 Singapore dollars", 2250, "not-usd"],
    ["Receipt", "Total $22.50 Hong Kong dollars", 2250, "not-usd"],
    ["Receipt", "Total $22.50 cad", 2250, "not-usd"],
    ["Receipt", "Total $22.50 aud", 2250, "not-usd"],
    ["Receipt", "Total $22.50 eur", 2250, "not-usd"],
    ["Receipt", "Total $22.50 gbp", 2250, "not-usd"],
    ["Receipt", "Total $22.50 mxn", 2250, "not-usd"],
    ["Receipt", "Total $22.50pesos", 2250, "not-usd"],
    ["Receipt", "22.50 USD\nTotal $22.50 pesos", 2250, "not-usd"],
    ["Receipt", "Total $22.50 US dollars", 2250, "ok"],
    ["Receipt", "Total $22.50 dollars", 2250, "ok"],
    ["Receipt", "Total $22.50 pound cake", 2250, "ok"],
    ["Receipt", "Total $22.50 real value", 2250, "ok"],
    ["Receipt", "Total $22.50 yenta", 2250, "ok"],
    ["Receipt", "Total $22.50 cadet", 2250, "ok"],
    ["Receipt", "Total $22.50 European", 2250, "ok"],
    ["Receipt", "Total $22.50 \npesos", 2250, "ok"],
    ["Receipt", "USD\n22.50 kr", 2250, "not-usd"],
    ["Receipt", "$\n22.50 kr", 2250, "not-usd"],
    ["Receipt", "1.00 | USD\n45.00 kr", 4500, "not-usd"],
    ["Receipt", "Total 45.00\nUSD", 4500, "not-usd"],
    ["Receipt", "Tax 1.00 USD\n22.50 euros", 2250, "not-usd"],
    ["Receipt", "Save 1.00 USD\n500.00 kr", 50000, "not-usd"],
    ["Receipt", "Fee 0.00 USD\n45.00", 4500, "not-usd"],
    ["Receipt", "1.00 $\n45.00", 4500, "not-usd"],
    ["Receipt", "1.00USD\n45.00", 4500, "not-usd"],
    ["Receipt", "1.00 US$\n45.00", 4500, "not-usd"],
    ["Receipt", "Fee 1.00 USD\n45", 4500, "missing"],
    ["Receipt", "Total USD\n45.00", 4500, "not-usd"],
    ["Receipt", "Total $\n45.00", 4500, "not-usd"],
    ["Receipt", "Fee 1.00 USD\nUSD 45.00", 4500, "ok"],
    ["Receipt", "Total 45.00 USD", 4500, "ok"],
    ["Receipt", "Total 45.00\nCharged $45.00", 4500, "ok"],
    ["Your $45.00 payment", "Total 45.00", 4500, "ok"],
    ["Receipt", "1 234.56 USD", 23456, "ok"],
    ["Receipt", "1'234.56 USD", 23456, "ok"],
    ["Receipt", "$1'234.56", 23456, "not-usd"],
    ["Receipt", "$1'234.56", 100, "ok"],
    ["Your $15.99 payment", "Thanks", 1599, "ok"],
    ["Receipt", "Total $5.00\nRefund policy: 30 days", 500, "ok"],
    ["Receipt", "Returns and refunds\n$5.00", 500, "ok"],
    ["Receipt", "Non-refundable fare $9.00", 900, "ok"],
    ["Receipt", "Total $12.00\nDiscount -$12.00", 1200, "ok"],
    ["Receipt", "Refunded items: none\nstuff\n$5.00", 500, "ok"],
    ["Your order", "Refund policy | Refund policy\nTotal $22.50", 2250, "ok"],
    ["Refund policy and refund policy", "Total $22.50", 2250, "ok"],
    ["Receipt", "Total 22.50 EUR\n1 item $22.50", 2250, "not-usd"],
    ["Receipt", "22.50 EUR\n1 item\n$22.50", 2250, "not-usd"],
    ["Receipt", "22.50 \u20ac\n1 item $22.50", 2250, "not-usd"],
    ["Receipt", ".45 USD", 4500, "missing"],
    ["Receipt", "$.45", 4500, "missing"],
    ["Receipt", ",45 USD", 4500, "missing"],
    ["Receipt", "$1 234.56", 23456, "missing"],
    ["Receipt", "$1 234.56", 100, "missing"],
    ["Receipt", "$1 234 567.89", 56789, "missing"],
    ["Receipt", "2 150.00 USD", 15000, "ok"],
    ["Receipt", "Total $22.50", 2251, "missing"],
    ["Receipt", "Total 22,50 $", 2250, "missing"],
    ["Receipt", "Total $1.234,56", 123456, "missing"],
    ["Receipt", "Total $12.345", 1234, "missing"],
    ["Receipt", "Total 45", 4500, "missing"],
    ["Receipt", "Total 45.00", 4500, "not-usd"],
    ["Receipt", "Fee €2\nTax $1.00\nTotal 45.00", 4500, "not-usd"],
    ["Receipt", "Total EUR 22.50", 2250, "not-usd"],
    ["Receipt", "Total €22.50", 2250, "not-usd"],
    ["Receipt", "Total C$5.00", 500, "not-usd"],
    ["Receipt", "Total $22.50 CAD", 2250, "not-usd"],
    ["Receipt", "Prices are in CAD.\nTotal $22.50", 2250, "not-usd"],
    ["Prices in CAD", "Total $22.50", 2250, "not-usd"],
    ["Receipt", "USD 22.50 or €22.50", 2250, "not-usd"],
    ["Refund issued", "Total $5.00", 500, "refund"],
    ["Receipt", "Total -$5.00", 500, "refund"],
    ["Receipt", "Refunded:\n\n$5.00", 500, "refund"],
    ["Receipt", "We credited $5.00 to you", 500, "refund"],
    ["Receipt", "$5.00 paid\nlater\nmoney back: $5.00", 500, "refund"],
  ])("%s / %s / %i is %s", (subject, body, cents, expected) => {
    expect(checkReceiptAmount(subject, body, cents)).toBe(expected);
  });

  it("refuses the sample refund and EUR emails, and accepts the trip receipt", () => {
    const messages = sampleBodies("2026-03-31");
    const check = (uid: number, cents: number) => {
      const m = messages.find((x) => x.messageId === `1-${uid}`)!;
      return checkReceiptAmount(m.subject, m.body, cents);
    };
    expect(check(6, 3995)).toBe("refund");
    expect(check(7, 2250)).toBe("not-usd");
    expect(check(10, 1540)).toBe("ok");
    expect(check(3, 2299)).toBe("ok");
  });

  it.each([
    "1,".repeat(262_144),
    "1.".repeat(262_144),
    "$".repeat(524_288),
    "1 ".repeat(262_144),
    "A".repeat(524_280) + "$5.00",
    "refund $5.00 ".repeat(40_000),
    "$5.00\n".repeat(87_000),
    "$5.00 ".repeat(87_000),
    "money ".repeat(87_000),
    "returns " + " ".repeat(524_000),
    "\n".repeat(524_000) + "$5.00",
    " ".repeat(524_000) + "$5.00",
    "-$".repeat(262_144) + "5",
    "$1" + " 234".repeat(131_000),
    "$1 234 ".repeat(74_000),
    ".45 ".repeat(131_000),
  ])("handles 512 KiB of hostile text %# in under 2 seconds", (text) => {
    const start = performance.now();
    checkReceiptAmount(text, text, 500);
    mentionsRefund(text);
    expect(performance.now() - start).toBeLessThan(2000);
  }, 20_000);
});
